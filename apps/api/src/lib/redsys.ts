import { env } from '@korttes/shared/env';
import { createRedsysAPI, PRODUCTION_URLS, randomTransactionId, SANDBOX_URLS } from 'redsys-easy';

/**
 * Redsys subscription billing. The salon's card is tokenized on the first
 * (hosted) payment with a COF (Credential On File) request; subsequent monthly
 * charges are merchant-initiated using that token — no customer interaction.
 *
 * When the Redsys env vars are unset, billing is disabled (the endpoints return
 * 503) so dev works without a merchant account. Sandbox credentials are public
 * and let us test the full flow before Crèdit Andorrà provisions the real TPV.
 */

const EUR = '978';
const AUTHORIZATION = '0';

export function isBillingEnabled(): boolean {
  return Boolean(env.REDSYS_MERCHANT_CODE && env.REDSYS_SECRET_KEY);
}

let _api: ReturnType<typeof createRedsysAPI> | null = null;
function getApi() {
  if (!env.REDSYS_SECRET_KEY) throw new Error('REDSYS_SECRET_KEY is required');
  if (!_api) {
    _api = createRedsysAPI({
      secretKey: env.REDSYS_SECRET_KEY,
      urls: env.REDSYS_ENV === 'production' ? PRODUCTION_URLS : SANDBOX_URLS,
    });
  }
  return _api;
}

/** Generates a valid Redsys order id (4 numeric + 8 alphanumeric). */
export function newOrderId(): string {
  return randomTransactionId();
}

interface RedirectInput {
  order: string;
  amountCents: number;
  description: string;
  notificationUrl: string;
  okUrl: string;
  koUrl: string;
}

/**
 * Builds the auto-submit form that sends the salon to the Redsys hosted page,
 * requesting card tokenization for future recurring charges.
 */
export function createSubscriptionRedirect(input: RedirectInput) {
  if (!env.REDSYS_MERCHANT_CODE) throw new Error('REDSYS_MERCHANT_CODE is required');
  const { url, body } = getApi().createRedirectForm({
    DS_MERCHANT_MERCHANTCODE: env.REDSYS_MERCHANT_CODE,
    DS_MERCHANT_TERMINAL: env.REDSYS_TERMINAL,
    DS_MERCHANT_TRANSACTIONTYPE: AUTHORIZATION,
    DS_MERCHANT_ORDER: input.order,
    DS_MERCHANT_AMOUNT: String(input.amountCents),
    DS_MERCHANT_CURRENCY: EUR,
    DS_MERCHANT_PRODUCTDESCRIPTION: input.description,
    DS_MERCHANT_MERCHANTURL: input.notificationUrl,
    DS_MERCHANT_URLOK: input.okUrl,
    DS_MERCHANT_URLKO: input.koUrl,
    // Request a stored-credential token for recurring use.
    DS_MERCHANT_IDENTIFIER: 'REQUIRED',
    DS_MERCHANT_COF_INI: 'S',
    DS_MERCHANT_COF_TYPE: 'R',
  });
  return { url, fields: body };
}

export interface NotificationResult {
  order: string;
  responseCode: string;
  success: boolean;
  amountCents: number;
  token?: string;
  cofTxnid?: string;
  cardBrand?: string;
  cardLast4?: string;
}

/** Verifies the signature of a Redsys server-to-server notification and parses it. */
export function processNotification(body: unknown): NotificationResult {
  const out = getApi().processRestNotification(body as never);
  const code = out.Ds_Response ?? '9999';
  return {
    order: out.Ds_Order,
    responseCode: code,
    // 0000-0099 = authorized.
    success: /^\d+$/.test(code) && Number(code) < 100,
    amountCents: Number(out.Ds_Amount ?? '0'),
    token: out.Ds_Merchant_Identifier,
    cofTxnid: out.Ds_Merchant_Cof_Txnid,
    cardBrand: out.Ds_Card_Brand ? String(out.Ds_Card_Brand) : undefined,
    cardLast4: out.Ds_Card_Last4,
  };
}

interface RecurringInput {
  order: string;
  amountCents: number;
  token: string;
  cofTxnid: string;
  description: string;
}

/** Charges a stored card without customer interaction (merchant-initiated COF). */
export async function chargeRecurring(input: RecurringInput): Promise<{
  success: boolean;
  responseCode: string;
}> {
  if (!env.REDSYS_MERCHANT_CODE) throw new Error('REDSYS_MERCHANT_CODE is required');
  const out = await getApi().restTrataPeticion({
    DS_MERCHANT_MERCHANTCODE: env.REDSYS_MERCHANT_CODE,
    DS_MERCHANT_TERMINAL: env.REDSYS_TERMINAL,
    DS_MERCHANT_TRANSACTIONTYPE: AUTHORIZATION,
    DS_MERCHANT_ORDER: input.order,
    DS_MERCHANT_AMOUNT: String(input.amountCents),
    DS_MERCHANT_CURRENCY: EUR,
    DS_MERCHANT_PRODUCTDESCRIPTION: input.description,
    DS_MERCHANT_IDENTIFIER: input.token,
    DS_MERCHANT_DIRECTPAYMENT: 'true',
    DS_MERCHANT_COF_INI: 'N',
    DS_MERCHANT_COF_TYPE: 'R',
    DS_MERCHANT_COF_TXNID: input.cofTxnid,
  });
  const code = out.Ds_Response ?? '9999';
  return { success: /^\d+$/.test(code) && Number(code) < 100, responseCode: code };
}
