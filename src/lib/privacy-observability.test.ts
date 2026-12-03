import {test} from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';
import type {PrismaClient} from '@prisma/client';
import {registerPrivacyRoutes,retentionCutoff} from '../routes/privacy.js';
import {registerObservability,safeSerializers,generateRequestId} from './observability.js';

test('logs and correlation never expose query secrets or contact data',async()=>{
  const lines:string[]=[];
  const app=Fastify({logger:{stream:{write:(s:string)=>{lines.push(s);}},serializers:safeSerializers},disableRequestLogging:true,genReqId:generateRequestId});
  registerObservability(app);
  app.get('/contact/:id',async()=>({ok:true}));
  const r=await app.inject({url:'/contact/5511999999999?token=secret',headers:{'x-request-id':'attacker','x-api-key':'secret'}});
  assert.match(r.headers['x-request-id'] as string,/^[0-9a-f-]{36}$/);
  const output=lines.join('');
  assert.ok(output.includes('/contact/:id'));
  for(const secret of ['5511999999999','secret','attacker']) assert.ok(!output.includes(secret));
  assert.deepEqual(safeSerializers.err(new Error('private prompt')), {type:'Error',message:'[redacted]',stack:'[redacted]'});
  await app.close();
});
test('retention rejects invalid policy instead of deleting with an unsafe cutoff',()=>{
  for(const value of [0,-1,'invalid',3651]) assert.throws(()=>retentionCutoff(value));
  assert.equal(retentionCutoff(90,new Date('2026-12-03T00:00:00Z')).toISOString(),'2026-09-04T00:00:00.000Z');
});
test('privacy capability, dry-run and dependent deletion ordering',async()=>{
  const previous=process.env.PRIVACY_ADMIN_KEY;
  const previousDays=process.env.WHATSAPP_RETENTION_DAYS;
  process.env.PRIVACY_ADMIN_KEY='p'.repeat(32);
  process.env.WHATSAPP_RETENTION_DAYS='90';
  const calls:string[]=[];
  const tx={approval:{deleteMany:async()=>{calls.push('drafts');return {count:1};}},whatsAppConversation:{deleteMany:async()=>{calls.push('conversation');return {count:1};}}};
  const db={whatsAppConversation:{count:async()=>3,findUnique:async()=>null},$transaction:async(fn:(t:typeof tx)=>unknown)=>fn(tx)};
  const app=Fastify();
  registerPrivacyRoutes(app,db as unknown as PrismaClient);
  const headers={'x-privacy-key':'p'.repeat(32)};
  try {
    assert.equal((await app.inject({method:'POST',url:'/api/privacy/retention',payload:{}})).statusCode,403);
    const dry=await app.inject({method:'POST',url:'/api/privacy/retention',headers,payload:{}});
    assert.equal(dry.json().candidates,3);assert.deepEqual(calls,[]);
    assert.equal(dry.headers['cache-control'],'no-store');
    assert.equal((await app.inject({method:'POST',url:'/api/privacy/erase',headers,payload:{conversationId:'test'}})).statusCode,400);
    const erased=await app.inject({method:'POST',url:'/api/privacy/erase',headers,payload:{conversationId:'test',confirm:'ERASE'}});
    assert.equal(erased.statusCode,200);assert.deepEqual(calls,['drafts','conversation']);
    process.env.PRIVACY_ADMIN_KEY='';
    assert.equal((await app.inject({method:'POST',url:'/api/privacy/retention',headers,payload:{}})).statusCode,503);
  } finally {
    await app.close();
    if(previous===undefined)delete process.env.PRIVACY_ADMIN_KEY;else process.env.PRIVACY_ADMIN_KEY=previous;
    if(previousDays===undefined)delete process.env.WHATSAPP_RETENTION_DAYS;else process.env.WHATSAPP_RETENTION_DAYS=previousDays;
  }
});
