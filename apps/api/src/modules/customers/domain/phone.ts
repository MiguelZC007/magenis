import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { BusinessError } from '../../shared/business-error.js';

export function normalizePhone(input: string) {
  const phone = parsePhoneNumberFromString(input, 'BO');
  if (!phone?.isValid()) throw new BusinessError('INVALID_PHONE', 400);
  return phone.number;
}
