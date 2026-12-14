import { addOrder, signIn } from '../../assets/js/store.js';

export const DEMO_ORDER = {
  id: 'DEMO-1001',
  createdAt: '2026-01-01T10:00:00.000Z',
  items: [{ id: 'p-01', name: 'قميص قطن كلاسيكي', price: 320, qty: 2 }],
  subtotal: 640,
  delivery: 25,
  total: 665,
  address: { name: 'اسم تجريبي', phone: '01000000000', city: 'city-1', address: 'شارع تجريبي ١٢', notes: '' },
  payment: 'cod',
  account: null,
  status: 'new',
};

export function asCustomer(storage) { signIn(storage, { phone: '01000000001', role: 'customer' }); }
export function asOwner(storage) { signIn(storage, { phone: '01000000002', role: 'owner' }); }
export function asDriver(storage) { signIn(storage, { phone: '01000000003', role: 'driver' }); }
export function withOrder(storage, order = DEMO_ORDER) { addOrder(storage, order); return order; }
