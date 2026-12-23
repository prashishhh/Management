export const groupLabels = {
  categories: 'Category',
  monthly: 'Month',
  yearly: 'Year',
  payment_methods: 'Payment method',
};
export function reportPath({ calendar = 'AD', from, to } = {}, type) {
  if (Boolean(from) !== Boolean(to)) throw Error('Choose both dates or use Month to date.');
  if (!['AD', 'BS'].includes(calendar)) throw Error('Choose AD or BS.');
  const params = new URLSearchParams({ calendar });
  if (from) {
    params.set('from', from);
    params.set('to', to);
  }
  if (type) {
    if (!['pdf', 'xlsx'].includes(type)) throw Error('Unsupported export format.');
    params.set('type', type);
  }
  return 'reports/' + (type ? 'export' : 'summary') + '/?' + params;
}
export function reportSections(report) {
  const {
    employees,
    letters,
    documents,
    leave_requests: leave,
    payroll_npr: payroll,
    expenses,
    income,
    net_npr: net,
  } = report;
  const register = (title, icon, data) => ({
    title,
    icon,
    selectable: true,
    total: data.total_npr,
    money: true,
    note:
      data.count +
      ' ' +
      (data.count === 1 ? 'entry' : 'entries') +
      ' · ' +
      report.calendar +
      ' calendar',
    groups: Object.keys(groupLabels).map((key) => ({
      key,
      label: groupLabels[key],
      data: data[key],
    })),
  });
  return [
    register('Income', 'income', income),
    register('Expenses', 'orders', expenses),
    {
      title: 'Net',
      icon: 'analytics',
      total: net,
      money: true,
      note: 'Income less expenses. Payroll is not included.',
      groups: [{ data: { Income: income.total_npr, Expenses: expenses.total_npr } }],
    },
    {
      title: 'Payroll',
      icon: 'revenue',
      total: payroll.payment,
      money: true,
      note: 'Salary payments by transaction date. Rates are excluded.',
      groups: [
        {
          data: {
            Payments: payroll.payment,
            Advances: payroll.advance,
            Deductions: payroll.deduction,
          },
        },
      ],
    },
    {
      title: 'Employees',
      icon: 'employees',
      total: employees.joined,
      note: 'Joined during this period',
      groups: [{ data: { Joined: employees.joined, Departed: employees.departed } }],
    },
    {
      title: 'Leave',
      icon: 'calendar',
      total: Object.values(leave).reduce((sum, n) => sum + n, 0),
      note: 'Requests overlapping this period',
      groups: [
        {
          data: {
            Pending: leave.pending || 0,
            Approved: leave.approved || 0,
            Rejected: leave.rejected || 0,
          },
        },
      ],
    },
    {
      title: 'Letters',
      icon: 'journal',
      total: letters.count,
      note: 'By letter date',
      groups: [
        {
          label: 'Direction',
          data: { Incoming: letters.direction.IN || 0, Outgoing: letters.direction.OUT || 0 },
        },
        { label: 'Status', data: letters.status },
      ],
    },
    {
      title: 'Documents',
      icon: 'audit',
      total: documents.count,
      note: 'Uploads by category',
      groups: [{ data: documents.categories }],
    },
  ];
}
export function listedSections(sections, search) {
  const query = search.trim().toLowerCase();
  if (!query) return sections;
  return sections.flatMap((section) => {
    if (section.title.toLowerCase().includes(query)) return [section];
    const groups = section.groups.filter((group) =>
      [group.label, ...Object.keys(group.data)].some((value) =>
        value?.toLowerCase().includes(query),
      ),
    );
    if (!groups.length && !section.note.toLowerCase().includes(query)) return [];
    return [{ ...section, preferredGroup: groups[0]?.key }];
  });
}
export function groupRows({ key, data }) {
  const rows = Object.entries(data);
  if (key === 'monthly' || key === 'yearly') return rows.sort(([a], [b]) => a.localeCompare(b));
  if (key) rows.sort((a, b) => Number(b[1]) - Number(a[1]));
  return rows;
}
