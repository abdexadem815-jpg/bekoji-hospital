import { Printer, Cross } from 'lucide-react';
import { Modal } from '../ui/Modal.tsx';
import { Button } from '../ui/Button.tsx';
import { formatFullName, formatPatientAge } from '../../../shared/validation.ts';
import type { Patient } from '../../../shared/types.ts';
import { apiRequest } from '../../services/api.ts';

export function PatientCardPrint({
  open,
  onClose,
  patient,
  hospitalName,
  hospitalLocation,
}: {
  open: boolean;
  onClose: () => void;
  patient: Patient | null;
  hospitalName: string;
  hospitalLocation: string;
}) {
  if (!patient) return null;

  const fullName = formatFullName(
    patient.first_name,
    patient.father_name,
    patient.grandfather_name
  );
  const ageText = formatPatientAge(
    patient.date_of_birth,
    patient.estimated_age_years,
    patient.is_age_estimated
  );

  const handlePrint = async () => {
    try {
      await apiRequest(`/api/patients/${patient.id}/print-card`, { method: 'POST' });
    } catch {
      // Do not block browser print dialog if audit request fails
    }
    window.print();
  };

  const cardBody = (
    <div className="print-surface rounded-lg border-2 border-[#0F5E59] bg-white overflow-hidden">
      <div className="bg-[#0F5E59] px-5 py-3.5 text-white flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Cross className="h-5 w-5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">{hospitalName}</p>
            <p className="text-[11px] text-emerald-100">{hospitalLocation}</p>
          </div>
        </div>
        <span className="text-xs font-medium uppercase tracking-wide text-lime-200">
          Patient Card
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Full Name</p>
            <p className="text-lg font-bold text-slate-900">{fullName}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-medium text-slate-500">Patient ID</p>
            <p className="font-mono-tabular text-base font-bold text-[#0F5E59]">
              {patient.patient_code}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs">
          <div>
            <span className="text-slate-500">Gender: </span>
            <span className="font-medium text-slate-900">{patient.gender}</span>
          </div>
          <div>
            <span className="text-slate-500">Age / DOB: </span>
            <span className="font-medium text-slate-900 tabular-nums">
              {ageText}
              {patient.date_of_birth ? ` (${patient.date_of_birth.slice(0, 10)})` : ''}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Phone: </span>
            <span className="font-mono-tabular font-medium text-slate-900">
              {patient.phone_number ?? 'Not provided'}
            </span>
          </div>
          <div>
            <span className="text-slate-500">Registered: </span>
            <span className="font-mono-tabular font-medium text-slate-900">
              {patient.registered_at.slice(0, 10)}
            </span>
          </div>
          <div className="col-span-2">
            <span className="text-slate-500">Address: </span>
            <span className="font-medium text-slate-900">
              {[patient.kebele_or_address, patient.woreda, patient.zone_or_city, patient.region]
                .filter(Boolean)
                .join(', ')}
            </span>
          </div>
          {patient.emergency_contact_name && (
            <div className="col-span-2">
              <span className="text-slate-500">Emergency Contact: </span>
              <span className="font-medium text-slate-900">
                {patient.emergency_contact_name}
                {patient.emergency_contact_phone ? ` (${patient.emergency_contact_phone})` : ''}
              </span>
            </div>
          )}
        </div>

        <p className="border-t border-slate-200 pt-2.5 text-[11px] text-slate-500">
          Please bring this card on every hospital visit to speed up registration and appointment check-in.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Printable Patient Registration Card"
        subtitle={`Patient ID: ${patient.patient_code}`}
        maxWidthClass="max-w-xl"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button onClick={handlePrint}>
              <Printer className="h-4 w-4" />
              Print Patient Card
            </Button>
          </>
        }
      >
        {cardBody}
      </Modal>

      {open && (
        <div className="print-only max-w-[148mm] mx-auto p-2">{cardBody}</div>
      )}
    </>
  );
}
