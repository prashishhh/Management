export const navigation = [
  { label: 'Overview', path: '/', icon: 'overview', group: 'Menu' },
  {
    label: 'Expenses',
    path: '/expenses',
    icon: 'orders',
  },
  {
    label: 'Income',
    path: '/income',
    icon: 'income',
    owner: true,
  },
  { label: 'Employees', path: '/employees', icon: 'dealers', group: 'Office' },
  {
    label: 'Leave',
    path: '/employee-leaves',
    icon: 'calendar',
    owner: true,
  },
  {
    label: 'Letters',
    path: '/letters',
    icon: 'journal',
  },
  {
    label: 'Documents',
    path: '/documents',
    icon: 'audit',
  },
  {
    label: 'Payroll',
    path: '/payroll',
    icon: 'revenue',
    owner: true,
  },
  { label: 'Reports', path: '/reports', icon: 'analytics', owner: true, group: 'General' },
  {
    label: 'Audit log',
    path: '/audit',
    icon: 'security',
    owner: true,
  },
  {
    label: 'Backups',
    path: '/backups',
    icon: 'inventory',
    owner: true,
  },
];

export function navigationFor(role) {
  return navigation.filter((item) => !item.owner || role === 'owner');
}
