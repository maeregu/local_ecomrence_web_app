'use client';

import { useTranslations } from 'next-intl';
import { isValidEthiopianPhone, validateEthiopianAddress } from '../lib/ethiopia.js';

export function useValidationMessages() {
  const t = useTranslations('validation');

  return {
    required: () => t('required'),
    email: () => t('email'),
    phone: (value) => (isValidEthiopianPhone(value) ? null : t('phone')),
    phoneFormat: () => t('phoneFormat'),
    passwordMin: () => t('passwordMin'),
    passwordMatch: () => t('passwordMatch'),
    minLength: (min) => t('minLength', { min }),
    maxLength: (max) => t('maxLength', { max }),
    positiveNumber: () => t('positiveNumber'),
    invalidCoupon: () => t('invalidCoupon'),
    selectAddress: () => t('selectAddress'),
    selectPayment: () => t('selectPayment'),
    invalidLocale: () => t('invalidLocale'),
    landmarkHelp: () => t('landmarkHelp'),
    address(fields) {
      const errors = validateEthiopianAddress(fields);
      const localized = {};
      for (const [key, code] of Object.entries(errors)) {
        localized[key] = t(code);
      }
      return localized;
    }
  };
}
