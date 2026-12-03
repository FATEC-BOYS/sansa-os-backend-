import type {FastifyInstance} from 'fastify';
import type {PrismaClient} from '@prisma/client';
import {z} from 'zod';

export function retentionCutoff(days: unknown, now = new Date()): Date {
  const parsed = z.coerce.number().int().min(1).max(3650).parse(days);
  return new Date(now.getTime() - parsed * 86400000);
}
export function registerPrivacyRoutes(app: FastifyInstance, prisma: PrismaClient) {
  // Separate operator capability in addition to the global internal API key.
  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.split('?')[0].startsWith('/api/privacy/')) return;
    const {constantTimeStringMatch} = await import('../lib/whatsapp-security.js');
    const key = process.env.PRIVACY_ADMIN_KEY;
    if (!key || key.length < 32) return reply.code(503).send({error: 'Privacy access not configured'});
    if (!constantTimeStringMatch(req.headers['x-privacy-key'], key))
      return reply.code(403).send({error: 'Forbidden'});
    reply.header('Cache-Control', 'no-store');
  });
  app.post<{Body:{conversationId?:string}}>('/api/privacy/export', async (req, reply) => {
    const body = z.object({conversationId:z.string().min(1).max(100)}).safeParse(req.body);
    if (!body.success) return reply.code(400).send({error:'Invalid conversation ID'});
    const data = await prisma.whatsAppConversation.findUnique({where:{id:body.data.conversationId},include:{messages:true,approvals:true}});
    if (!data) return reply.code(404).send({error:'Conversation not found'});
    return {scope:'local_whatsapp_history',exportedAt:new Date(),data};
  });
  app.post('/api/privacy/erase', async (req, reply) => {
    const body = z.object({conversationId:z.string().min(1).max(100),confirm:z.literal('ERASE')}).safeParse(req.body);
    if (!body.success) return reply.code(400).send({error:'Conversation ID and ERASE confirmation required'});
    const count = await prisma.$transaction(async tx => {
      await tx.approval.deleteMany({where:{conversationId:body.data.conversationId}});
      return tx.whatsAppConversation.deleteMany({where:{id:body.data.conversationId}});
    });
    req.log.info({event:'privacy_erasure',count:count.count},'Local WhatsApp erasure completed');
    return {scope:'local_whatsapp_history',deleted:count.count};
  });
  app.post('/api/privacy/retention', async (req, reply) => {
    const body = z.object({execute:z.boolean().default(false)}).strict().safeParse(req.body ?? {});
    if (!body.success) return reply.code(400).send({error:'Invalid retention request'});
    let cutoff:Date;
    try {cutoff=retentionCutoff(process.env.WHATSAPP_RETENTION_DAYS ?? '90');}
    catch {return reply.code(503).send({error:'Invalid retention configuration'});}
    // updatedAt accounts for recent workflow changes; inbound timestamp alone is insufficient.
    const where={updatedAt:{lt:cutoff}};
    if (!body.data.execute) return {dryRun:true,cutoff,candidates:await prisma.whatsAppConversation.count({where})};
    const deleted=await prisma.$transaction(async tx=>{
      await tx.approval.deleteMany({where:{conversation:{is:where}}});
      return tx.whatsAppConversation.deleteMany({where});
    });
    req.log.info({event:'privacy_retention',count:deleted.count},'Local WhatsApp retention completed');
    return {dryRun:false,cutoff,deleted:deleted.count};
  });
}
