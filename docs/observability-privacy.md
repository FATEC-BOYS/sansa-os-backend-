# Demonstração SANSA: observabilidade e privacidade

## New Relic

O comando `npm start` carrega o agente antes do servidor quando NEW_RELIC_LICENSE_KEY está presente. Configure essa chave privada e NEW_RELIC_APP_NAME no serviço backend. Sem chave, a aplicação funciona com logs locais. Não use variáveis públicas do frontend. Faça build antes de iniciar.

Logs HTTP contêm método, modelo da rota, status, duração e ID gerado pelo servidor (também retornado em x-request-id). URLs brutas, query strings, headers, IPs e corpos não são serializados. Mensagens de exceções não entram no serializador de erros. O agente exclui parâmetros, headers, URLs e SQL; encaminhamento automático de logs e captura de IA ficam desativados. Não adicione conteúdo de conversas como atributos personalizados.

No APM, gere tráfego e confira transações, latência e erros. Exemplo NRQL:

```sql
SELECT count(*), percentile(duration, 95), percentage(count(*), WHERE error IS true)
FROM Transaction WHERE appName = 'sansa-os-backend' TIMESERIES
```

Configure alertas na conta após medir uma linha de base. Não há dashboard ou alerta remoto criado por este código. Rastreamento automático depende da compatibilidade das bibliotecas; não há captura de prompts nem avaliação de qualidade dos agentes.

## Operações de privacidade (escopo local do WhatsApp)

Todas as rotas exigem x-api-key (INTERNAL_API_KEY) e x-privacy-key (PRIVACY_ADMIN_KEY, mínimo 32 caracteres). Use um cliente interno; nunca coloque a chave administrativa no navegador. Respostas usam Cache-Control: no-store. O operador deve verificar a identidade do solicitante antes de exportar ou apagar.

- POST /api/privacy/export: JSON {"conversationId":"ID"}. Exporta conversa, mensagens e rascunhos relacionados.
- POST /api/privacy/erase: JSON {"conversationId":"ID","confirm":"ERASE"}. Apaga rascunhos e conversa em transação; mensagens são removidas por cascade. Exclusão é irreversível.
- POST /api/privacy/retention: JSON {} apenas conta candidatas inativas. {"execute":true} apaga conversas inativas e rascunhos. WHATSAPP_RETENTION_DAYS define o prazo, padrão ilustrativo de 90 dias; use updatedAt para considerar mudanças recentes. Nenhum cron é instalado: agende somente após aprovar política e conferir a simulação.

Contagens de exclusão são registradas sem conteúdo ou identificadores do contato. Os logs operacionais não substituem uma trilha de auditoria durável com identidade individual do operador.

## Limites e decisões pendentes

Esses controles não certificam conformidade integral com LGPD. Defina finalidade, base legal, aviso de privacidade, responsáveis, fornecedores, prazos e procedimento de incidentes conforme o uso real. A chave administrativa compartilhada não é RBAC nem autenticação individual.

Exportação/exclusão cobre somente WhatsAppConversation, WhatsAppMessage e Approval relacionados. CRM, e-mails, propostas comerciais, atividades históricas, backups, Meta e outros fornecedores não são apagados por essas rotas. A exclusão não impede que uma nova mensagem recrie o contato. Opt-out e exclusão têm propósitos distintos.

## Roteiro de apresentação

Use somente dados fictícios. Mostre uma mensagem de teste já recebida pelo webhook assinado da Meta, o estágio de atendimento e o rascunho com aprovação humana. Mostre o x-request-id e o log seguro, depois a transação no APM (exige credencial e conectividade reais). Demonstre exportação, simulação de retenção e exclusão exclusivamente de uma conversa fictícia. A integração existente é WhatsApp Cloud API, não Evolution API.
