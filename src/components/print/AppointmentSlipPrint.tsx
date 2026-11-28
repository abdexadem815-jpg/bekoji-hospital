import { Printer, Cross } from 'lucide-react';
import { Modal } from '../ui/Modal.tsx';
import { Button } from '../ui/Button.tsx';
import { formatTime12h } from '../../../shared/appointmentRules.ts';
import type { Appointment } from '../../../shared/types.ts';

export function AppointmentSlipPrint({
  open,
  onClose,
  appointment,
  hospitalName,
  hospitalLocation,
}: {
  open: boolean;
  onClose: () => void;
  appointment: Appointment | null;
  hospitalName: string;
  hospitalLocation: string;
}) {
  if (!appointment) return null;

  const slipBody = (
    <div className="print-surface rounded-lg border border-slate-300 bg-white overflow-hidden">
      <div className="bg-[#0F5E59] px-5 py-3 text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cross className="h-4 w-4" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">{hospitalName}</p>
            <p className="text-[11px] text-emerald-100">{hospitalLocation}</p>
          </div>
        </div>
        <span className="text-xs font-medium uppercase tracking-wide text-lime-200">
          Appointment Slip
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <p className="text-[11px] text-slate-500">Appointment ID</p>
            <p className="font-mono-tabular text-base font-bold text-[#0F5E59]">
              {appointment.appointment_code}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500">Scheduled Date & Time</p>
            <p className="font-mono-tabular text-sm font-bold text-slate-900">
              {appointment.appointment_date} · {formatTime12h(appointment.appointment_time)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
          <div>
            <span className="text-slate-500">Patient: </span>
            <span className="font-semibold text-slate-900">{appointment.patient_name}</span>
          </div>
          <div>
            <span className="text-slate-500">Patient ID: </span>
            <span className="font-mono-tabular font-medium text-slate-900">
              {appointment.patient_code}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Department: </span>
            <span className="font-medium text-slate-900">{appointment.department_name}</span>
          </div>
          <div>
            <span className="text-slate-500">Doctor: </span>
            <span className="font-medium text-slate-900">{appointment.doctor_name}</span>
          </div>
          <div className="col-span-2">
            <span className="text-slate-500">Reason for Visit: </span>
            <span className="font-medium text-slate-900">{appointment.reason_for_visit}</span>
          </div>
          <div>
            <span className="text-slate-500">Status: </span>
            <span className="font-medium text-slate-900">{appointment.status}</span>
          </div>
        </div>

        <p className="border-t border-slate-200 pt-2.5 text-[11px] text-slate-600">
          Please arrive at the Outpatient Reception Desk at least 15 minutes before your scheduled appointment time.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Printable Appointment Slip"
        subtitle={`Appointment ID: ${appointment.appointment_code}`}
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Appointment Slip
            </Button>
          </>
        }
      >
        {slipBody}
      </Modal>

      {open && <div className="print-only max-w-[148mm] mx-auto p-2">{slipBody}</div>}
    </>
  );
}
