import Employees from '../employees/Employees';
import Expenses, { Income } from '../expenses/Expenses';
import Leave from '../leave/Leave';
import Letters from '../letters/Letters';
import Documents from '../documents/Documents';
import Payroll from '../payroll/Payroll';
import Reports from '../reports/Reports';
import AuditLog from '../activity/AuditLog';
import Backups from '../backups/Backups';
import { EmployeeDirectory } from './components/EmployeePicker';
import { Fragment } from 'react';

const registers = {
  '/employees': Employees,
  '/employee-leaves': Leave,
  '/expenses': Expenses,
  '/income': Income,
  '/letters': Letters,
  '/documents': Documents,
  '/payroll': Payroll,
  '/reports': Reports,
  '/audit': AuditLog,
  '/backups': Backups,
};

export default function Register({ path, ...props }) {
  const Feature = registers[path];
  const Directory = Feature === Payroll || Feature === Leave ? EmployeeDirectory : Fragment;
  return (
    <Directory>
      <Feature {...props} />
    </Directory>
  );
}
