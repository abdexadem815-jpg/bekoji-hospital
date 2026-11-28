import type { DbExecutor } from '../db/adapter.ts';

async function incrementSequence(tx: DbExecutor, key: string): Promise<number> {
  const existing = await tx.queryOne<{ last_number: number }>(
    'SELECT last_number FROM id_sequences WHERE sequence_key = ? FOR UPDATE',
    [key]
  );

  if (!existing) {
    await tx.execute('INSERT INTO id_sequences (sequence_key, last_number) VALUES (?, 1)', [key]);
    return 1;
  }

  const next = Number(existing.last_number) + 1;
  await tx.execute('UPDATE id_sequences SET last_number = ? WHERE sequence_key = ?', [next, key]);
  return next;
}

export async function generatePatientCode(tx: DbExecutor): Promise<string> {
  const year = new Date().getFullYear();
  const next = await incrementSequence(tx, `PATIENT_${year}`);
  return `BPH-${year}-${String(next).padStart(6, '0')}`;
}

export async function generateAppointmentCode(tx: DbExecutor, appointmentDate: string): Promise<string> {
  const compactDate = appointmentDate.replace(/-/g, '');
  const next = await incrementSequence(tx, `APPT_${compactDate}`);
  return `APT-${compactDate}-${String(next).padStart(4, '0')}`;
}

export async function generateDepartmentCode(tx: DbExecutor): Promise<string> {
  const next = await incrementSequence(tx, 'DEPARTMENT');
  return `DEP-${String(next).padStart(3, '0')}`;
}

export async function generateDoctorCode(tx: DbExecutor): Promise<string> {
  const next = await incrementSequence(tx, 'DOCTOR');
  return `DOC-${String(next).padStart(3, '0')}`;
}

export async function generateStaffCode(tx: DbExecutor): Promise<string> {
  const next = await incrementSequence(tx, 'STAFF');
  return `STF-${String(next).padStart(3, '0')}`;
}
