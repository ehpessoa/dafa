// POST /api/welcome → DESATIVADO: as boas-vindas por WhatsApp foram desligadas (template recusado pela Meta como
// INCORRECT_CATEGORY). Mantida só para clientes antigos em cache; não envia nada. O catálogo (dafa_boas_vindas) segue em _lib/whatsapp.ts.
import { json } from './_lib/server.js';

export default {
  async fetch(): Promise<Response> {
    return json({ sent: false, disabled: true });
  },
};
