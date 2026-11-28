# WhatsApp: Cloud API oficial da Meta

Substitui a Evolution API (instância conectada por QR code, `https://zap.senszia.com`). Código: `web/api/_lib/whatsapp.ts`; envio comum: `sendWhatsApp()` em `web/api/_lib/server.ts`.

## Por que tudo virou template

Todas as mensagens do app partem do sistema, sem o aluno ter escrito antes para o número, isto é, **fora da janela de atendimento de 24 h**. Nessa situação a Cloud API só aceita **template aprovado** (texto fixo + variáveis curtas de uma linha); texto livre é recusado. Consequências: o texto não pode mais ser alterado só no código (mudou o texto, precisa de novo template aprovado), e as listas em várias linhas (alertas de atraso) viram uma única linha separada por `;`.

## Inventário: o que era enviado pela Evolution e como ficou

Antes, todas as 6 rotas passavam por `sendWhatsAppText(phone, text)` (`POST /message/sendText/{instância}`).

| # | Mensagem | Rota (arquivo) | Template | Categoria | Variáveis |
|---|---|---|---|---|---|
| 1 | Código de verificação do número (cadastro) | `verify-send.ts` | `dafa_codigo_verificacao` | AUTHENTICATION | código |
| 2 | Código para redefinir a senha | `reset-request.ts` | `dafa_codigo_verificacao` | AUTHENTICATION | código |
| 3 | Código para confirmar novo WhatsApp | `phone-change-send.ts` | `dafa_codigo_verificacao` | AUTHENTICATION | código |
| 4 | Boas-vindas (uma vez por conta) | `welcome.ts` | `dafa_boas_vindas` | UTILITY | nome, e-mail |
| 5 | Convite de aluno com link | `invite-send.ts` | `dafa_convite_aluno` | UTILITY | nome, link |
| 6 | Convite de tutor com link | `invite-send.ts` | `dafa_convite_tutor` | UTILITY | nome, link |
| 7 | Alerta de atraso ao aluno | `overdue-alerts.ts` → `_lib/overdue.ts` | `dafa_atraso_aluno` | UTILITY | nome, quantidade, entregas, link |
| 8 | Resumo de atrasos ao tutor | `overdue-alerts.ts` → `_lib/overdue.ts` | `dafa_atraso_tutor` | UTILITY | quantidade, alunos, pausados, link |

Não há mensagem **recebida** no DAFA (nenhum webhook): a migração é só de envio. Respostas dos alunos ao número chegam ao WhatsApp/aplicativo do número, não ao app.

## Colocando no ar

1. **Número:** um número ligado à Cloud API na WABA. ⚠️ Um número que está conectado por QR (Evolution) ou no app WhatsApp Business **não pode ser usado ao mesmo tempo** na Cloud API sem migração/coexistência (confirmar no WhatsApp Manager); se for o mesmo número, a Evolution para de funcionar nele.
2. **Token:** usuário do sistema com as permissões `whatsapp_business_messaging` e `whatsapp_business_management`, token permanente.
3. **Templates:** na sua máquina, com `WHATSAPP_WABA_ID` e `WHATSAPP_ACCESS_TOKEN`:
   ```bash
   npm run sync:whatsapp                 # lista o status (nada é criado)
   npm run sync:whatsapp -- --submit     # cria os que faltam e envia para aprovação
   ```
   Repita até todos aparecerem `APPROVED` (minutos a horas). Enquanto não aprovado, o envio falha com o erro da Meta (ex.: `132001`) e as rotas respondem 502, como já faziam com a Evolution fora do ar.
4. **Vercel:** defina `WHATSAPP_PHONE_NUMBER_ID` e `WHATSAPP_ACCESS_TOKEN`; remova `EVOLUTION_API_URL`, `EVOLUTION_API_KEY` e `EVOLUTION_INSTANCE`.
5. **Teste:** crie um convite para o seu número, peça um código em "Esqueci minha senha" e rode `{"force": true}` no alerta de atraso (ver [07](07-alertas-de-atraso.md)).

## Testes

```bash
npm run test:whatsapp     # catálogo, parâmetros, envio e cadastro de templates, com a Meta simulada
npm run test:overdue      # regras de atraso + envio (veja a nota abaixo)
```

`test:overdue` depende da data de hoje (cadastros criados depois de 13/11/2026 ficam fora da regra "cadastro após o prazo"); ele já falhava assim antes da migração e deve ser corrigido à parte.

## Pontos de atenção

- **Aprovação e categoria:** a Meta pode reclassificar `dafa_convite_*` como MARKETING (convite com link), o que muda o preço e exige opt-in; confira a categoria devolvida na criação.
- **Código no template de autenticação:** a Meta define o corpo ("seu código de verificação é …"); o texto "vale por 15 minutos" vem do rodapé com `code_expiration_minutes: 15`, igual ao prazo real do código no banco.
- **Mensagem com link:** os links dos convites e alertas vão como variável do corpo (`APP_URL` pode mudar sem novo template).
- **Custo:** passa a haver cobrança por mensagem de template entregue (utilidade e autenticação) segundo a tabela de preços da Meta.
- **Versão da Graph API** (`v20.0`): confirmar na documentação da Meta se ainda é aceita; troque por `WHATSAPP_GRAPH_VERSION` sem alterar o código.
