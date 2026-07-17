import { redirect } from '../../../i18n/navigation.js';

export default function CartRedirectPage() {
  redirect('/checkout');
}
