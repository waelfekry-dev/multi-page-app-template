// تصنيفات تجريبية للعرض فقط.
export const CATEGORIES = [
  { id: 'clothes', name: 'ملابس', icon: 'shirt', a: '#c7d2fe', b: '#a5b4fc' },
  { id: 'shoes', name: 'أحذية', icon: 'shoe', a: '#bfdbfe', b: '#93c5fd' },
  { id: 'bags', name: 'حقائب', icon: 'bag', a: '#fbcfe8', b: '#f9a8d4' },
  { id: 'watches', name: 'ساعات', icon: 'watch', a: '#fde68a', b: '#fcd34d' },
  { id: 'perfumes', name: 'عطور', icon: 'bottle', a: '#bbf7d0', b: '#86efac' },
  { id: 'accessories', name: 'إكسسوارات', icon: 'glasses', a: '#e9d5ff', b: '#d8b4fe' },
];

export function findCategory(id) {
  return CATEGORIES.find((category) => category.id === id) || null;
}
