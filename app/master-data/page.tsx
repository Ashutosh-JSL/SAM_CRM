'use client';

import { useEffect, useState } from 'react';
import AppShell from '../components/AppShell';

type Shift = {
  ShiftID: number;
  ShiftName: string | null;
};

type WorkCenter = {
  WorkCenterID: number;
  WorkCenterName: string | null;
};

type Employee = {
  EmployeeID: string;
  EmployeeName: string | null;
  Role: string | null;
};

type MasterDataResponse = {
  success?: boolean;
  message?: string;
  shifts?: Shift[];
  workCenters?: WorkCenter[];
  employees?: Employee[];
};

type ApiResponse = {
  success?: boolean;
  message?: string;
};

export default function MasterDataPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [shiftName, setShiftName] = useState('');
  const [workCenterName, setWorkCenterName] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [employeeName, setEmployeeName] = useState('');
  const [employeeRole, setEmployeeRole] = useState('');
  const [isLoadingMasters, setIsLoadingMasters] = useState(false);
  const [isSavingShift, setIsSavingShift] = useState(false);
  const [isSavingWorkCenter, setIsSavingWorkCenter] = useState(false);
  const [isSavingEmployee, setIsSavingEmployee] = useState(false);
  const [masterMessage, setMasterMessage] = useState('');
  const [masterError, setMasterError] = useState('');

  const loadMasters = async () => {
    setIsLoadingMasters(true);
    setMasterError('');

    try {
      const response = await fetch('/api/master-data');
      const data = (await response.json()) as MasterDataResponse;

      if (!response.ok) {
        throw new Error(data.message ?? 'Unable to load master data.');
      }

      setShifts(data.shifts ?? []);
      setWorkCenters(data.workCenters ?? []);
      setEmployees(data.employees ?? []);
    } catch (error) {
      setMasterError(
        error instanceof Error ? error.message : 'Unable to load master data.',
      );
    } finally {
      setIsLoadingMasters(false);
    }
  };

  useEffect(() => {
    let ignore = false;

    async function loadInitialMasters() {
      setIsLoadingMasters(true);
      setMasterError('');

      try {
        const response = await fetch('/api/master-data');
        const data = (await response.json()) as MasterDataResponse;

        if (!response.ok) {
          throw new Error(data.message ?? 'Unable to load master data.');
        }

        if (!ignore) {
          setShifts(data.shifts ?? []);
          setWorkCenters(data.workCenters ?? []);
          setEmployees(data.employees ?? []);
        }
      } catch (error) {
        if (!ignore) {
          setMasterError(
            error instanceof Error
              ? error.message
              : 'Unable to load master data.',
          );
        }
      } finally {
        if (!ignore) {
          setIsLoadingMasters(false);
        }
      }
    }

    loadInitialMasters();

    return () => {
      ignore = true;
    };
  }, []);

  return (
    <AppShell pageTitle="Master Data">
      {() => {
        const saveMaster = async (
          type: 'shift' | 'work-center' | 'employee',
        ) => {
          const setSaving =
            type === 'shift'
              ? setIsSavingShift
              : type === 'work-center'
                ? setIsSavingWorkCenter
                : setIsSavingEmployee;

          setSaving(true);
          setMasterError('');
          setMasterMessage('');

          try {
            const response = await fetch('/api/master-data', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                type,
                name:
                  type === 'shift'
                    ? shiftName
                    : type === 'work-center'
                      ? workCenterName
                      : employeeName,
                employeeId,
                role: employeeRole,
              }),
            });
            const data = (await response.json()) as ApiResponse;

            if (!response.ok) {
              setMasterError(data.message ?? 'Unable to save master data.');
              return;
            }

            await loadMasters();
            setMasterMessage(data.message ?? 'Master data saved successfully.');

            if (type === 'shift') {
              setShiftName('');
            } else if (type === 'work-center') {
              setWorkCenterName('');
            } else {
              setEmployeeId('');
              setEmployeeName('');
              setEmployeeRole('');
            }
          } catch {
            setMasterError('Could not reach the master data service.');
          } finally {
            setSaving(false);
          }
        };

        return (
          <section className="w-full px-3 py-6 sm:px-5 lg:px-8">
            <div className="mb-6 rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-2xl font-semibold text-slate-950">
                    Master Data Setup
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Add active shifts, work centers, and employees.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    Shifts: {shifts.length}
                  </span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    Work Centers: {workCenters.length}
                  </span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                    Employees: {employees.length}
                  </span>
                </div>
              </div>
            </div>

            {masterError ? (
              <p className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {masterError}
              </p>
            ) : null}

            {masterMessage ? (
              <p className="mb-5 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                {masterMessage}
              </p>
            ) : null}

            <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-4">
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  saveMaster('shift');
                }}
                className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.08)] 2xl:col-span-1"
              >
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">
                    Shift Name
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={shiftName}
                    onChange={(event) => setShiftName(event.target.value)}
                    className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                    placeholder="A"
                  />
                </label>
                <button
                  type="submit"
                  disabled={isSavingShift || isLoadingMasters}
                  className="mt-4 h-10 rounded-md bg-[#123c35] px-4 text-sm font-semibold text-white transition hover:bg-[#0f302b] disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  {isSavingShift ? 'Saving...' : 'Add Shift'}
                </button>
              </form>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  saveMaster('work-center');
                }}
                className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.08)] 2xl:col-span-1"
              >
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-slate-700">
                    Work Center Name
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={workCenterName}
                    onChange={(event) => setWorkCenterName(event.target.value)}
                    className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                    placeholder="Mill 1"
                  />
                </label>
                <button
                  type="submit"
                  disabled={isSavingWorkCenter || isLoadingMasters}
                  className="mt-4 h-10 rounded-md bg-[#123c35] px-4 text-sm font-semibold text-white transition hover:bg-[#0f302b] disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  {isSavingWorkCenter ? 'Saving...' : 'Add Work Center'}
                </button>
              </form>

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  saveMaster('employee');
                }}
                className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.08)] lg:col-span-2 2xl:col-span-2"
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Employee ID
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={20}
                      value={employeeId}
                      onChange={(event) => setEmployeeId(event.target.value)}
                      className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                      placeholder="90012026"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Employee Name
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={employeeName}
                      onChange={(event) => setEmployeeName(event.target.value)}
                      className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                      placeholder="Ashutosh Agrawal"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-slate-700">
                      Role
                    </span>
                    <input
                      type="text"
                      maxLength={50}
                      value={employeeRole}
                      onChange={(event) => setEmployeeRole(event.target.value)}
                      className="h-11 w-full rounded-md border border-slate-300 px-3 outline-none transition focus:border-[#1b8484] focus:ring-4 focus:ring-[#1b8484]/15"
                      placeholder="Operator"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={isSavingEmployee || isLoadingMasters}
                  className="mt-4 h-10 rounded-md bg-[#123c35] px-4 text-sm font-semibold text-white transition hover:bg-[#0f302b] disabled:cursor-not-allowed disabled:bg-slate-400"
                >
                  {isSavingEmployee ? 'Saving...' : 'Add Employee'}
                </button>
              </form>
            </div>

            <div className="mt-8 grid gap-5 xl:grid-cols-4">
              <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.06)]">
                <h2 className="text-lg font-semibold">Shift Grid</h2>
                <div className="mt-4 overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">ID</th>
                        <th className="px-4 py-3 font-semibold">Shift</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {shifts.length > 0 ? (
                        shifts.map((shift) => (
                          <tr
                            key={shift.ShiftID}
                            className="transition hover:bg-[#f8faf9]"
                          >
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {shift.ShiftID}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {shift.ShiftName}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={2}
                            className="px-4 py-6 text-center text-slate-500"
                          >
                            No active shifts found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.06)]">
                <h2 className="text-lg font-semibold">Work Center Grid</h2>
                <div className="mt-4 overflow-x-auto rounded-md border border-slate-200">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">ID</th>
                        <th className="px-4 py-3 font-semibold">
                          Work Center
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {workCenters.length > 0 ? (
                        workCenters.map((workCenter) => (
                          <tr
                            key={workCenter.WorkCenterID}
                            className="transition hover:bg-[#f8faf9]"
                          >
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {workCenter.WorkCenterID}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {workCenter.WorkCenterName}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={2}
                            className="px-4 py-6 text-center text-slate-500"
                          >
                            No active work centers found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-[0_18px_60px_rgba(15,23,42,0.06)] xl:col-span-2">
                <h2 className="text-lg font-semibold">Employee Grid</h2>
                <div className="mt-4 overflow-x-auto rounded-md border border-slate-200">
                  <table className="min-w-[520px] w-full border-collapse text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">
                          Employee ID
                        </th>
                        <th className="px-4 py-3 font-semibold">Name</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {employees.length > 0 ? (
                        employees.map((employee) => (
                          <tr
                            key={employee.EmployeeID}
                            className="hover:bg-slate-50"
                          >
                            <td className="px-4 py-3 font-semibold text-slate-800">
                              {employee.EmployeeID}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {employee.EmployeeName ?? '-'}
                            </td>
                            <td className="px-4 py-3 text-slate-700">
                              {employee.Role ?? '-'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={3}
                            className="px-4 py-6 text-center text-slate-500"
                          >
                            No active employees found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </section>
        );
      }}
    </AppShell>
  );
}
