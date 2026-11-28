import { getDb } from './db/adapter.ts';
import { generateAppointmentCode, generatePatientCode } from './services/idService.ts';
import { getNowIsoDateTime, getTodayIsoDate } from './services/settingsService.ts';

async function runDemoSeed(): Promise<void> {
  const db = getDb();
  await db.ping();

  const existingPatients = await db.queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM patients');
  if (Number(existingPatients?.cnt || 0) > 0) {
    console.log('Database already contains patient records. Skipping demo seed.');
    await db.close();
    return;
  }

  const anyStaff = await db.queryOne<{ id: number }>('SELECT id FROM users ORDER BY id ASC LIMIT 1');
  if (!anyStaff) {
    console.error(
      'No staff user exists yet. Start the app, complete the Initial Hospital Administrator setup at /login, and then run `npm run seed:demo`.'
    );
    await db.close();
    process.exit(1);
  }

  const doctors = await db.query<{ id: number; department_id: number; full_name: string }>(
    'SELECT id, department_id, full_name FROM doctors WHERE is_active = 1 ORDER BY id ASC'
  );
  if (doctors.length === 0) {
    console.error('No active doctors found.');
    await db.close();
    process.exit(1);
  }

  const samplePatients = [
    {
      first_name: 'Abebe',
      father_name: 'Kebede',
      grandfather_name: 'Girma',
      gender: 'Male',
      date_of_birth: '1988-03-14',
      estimated_age_years: null,
      is_age_estimated: 0,
      phone_number: '+251911203040',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Limuna Bilbilo',
      kebele_or_address: 'Bekoji 01 Kebele',
      emergency_contact_name: 'Almaz Kebede',
      emergency_contact_phone: '+251911203041',
    },
    {
      first_name: 'Chaltu',
      father_name: 'Tadesse',
      grandfather_name: 'Daba',
      gender: 'Female',
      date_of_birth: '1995-07-22',
      estimated_age_years: null,
      is_age_estimated: 0,
      phone_number: '+251912345678',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Limuna Bilbilo',
      kebele_or_address: 'Bekoji 02 Kebele',
      emergency_contact_name: 'Tadesse Daba',
      emergency_contact_phone: '+251912345679',
    },
    {
      first_name: 'Bekele',
      father_name: 'Gemechu',
      grandfather_name: null,
      gender: 'Male',
      date_of_birth: null,
      estimated_age_years: 64,
      is_age_estimated: 1,
      phone_number: '+251913987654',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Digalu Tijo',
      kebele_or_address: 'Sagure Road',
      emergency_contact_name: 'Feyisa Bekele',
      emergency_contact_phone: '+251913987655',
    },
    {
      first_name: 'Hanna',
      father_name: 'Mekonnen',
      grandfather_name: 'Tesfaye',
      gender: 'Female',
      date_of_birth: '2019-11-03',
      estimated_age_years: null,
      is_age_estimated: 0,
      phone_number: '+251914556677',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Limuna Bilbilo',
      kebele_or_address: 'Lemu Michael',
      emergency_contact_name: 'Mekonnen Tesfaye',
      emergency_contact_phone: '+251914556677',
    },
    {
      first_name: 'አማኑኤል',
      father_name: 'ታደሰ',
      grandfather_name: 'በላይ',
      gender: 'Male',
      date_of_birth: '1992-01-19',
      estimated_age_years: null,
      is_age_estimated: 0,
      phone_number: '+251915223344',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Shirka',
      kebele_or_address: 'Gobesa Town',
      emergency_contact_name: 'Martha Tadesse',
      emergency_contact_phone: '+251915223345',
    },
    {
      first_name: 'Bontu',
      father_name: 'Negash',
      grandfather_name: 'Worku',
      gender: 'Female',
      date_of_birth: '1998-09-10',
      estimated_age_years: null,
      is_age_estimated: 0,
      phone_number: '+251916889900',
      region: 'Oromia',
      zone_or_city: 'Arsi',
      woreda: 'Limuna Bilbilo',
      kebele_or_address: 'Meraro',
      emergency_contact_name: 'Negash Worku',
      emergency_contact_phone: '+251916889901',
    },
  ];

  const today = getTodayIsoDate();
  const tomorrowDate = new Date(`${today}T00:00:00`);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  if (tomorrowDate.getDay() === 0) tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = [
    tomorrowDate.getFullYear(),
    String(tomorrowDate.getMonth() + 1).padStart(2, '0'),
    String(tomorrowDate.getDate()).padStart(2, '0'),
  ].join('-');

  await db.transaction(async (tx) => {
    const nowDt = getNowIsoDateTime();
    const patientIds: number[] = [];

    for (const p of samplePatients) {
      const code = await generatePatientCode(tx);
      const res = await tx.execute(
        `INSERT INTO patients (
          patient_code, first_name, father_name, grandfather_name, gender,
          date_of_birth, estimated_age_years, is_age_estimated, phone_number,
          region, zone_or_city, woreda, kebele_or_address,
          emergency_contact_name, emergency_contact_phone, is_active, registered_by, registered_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          code,
          p.first_name,
          p.father_name,
          p.grandfather_name,
          p.gender,
          p.date_of_birth,
          p.estimated_age_years,
          p.is_age_estimated,
          p.phone_number,
          p.region,
          p.zone_or_city,
          p.woreda,
          p.kebele_or_address,
          p.emergency_contact_name,
          p.emergency_contact_phone,
          anyStaff.id,
          nowDt,
          nowDt,
        ]
      );
      patientIds.push(res.insertId);
    }

    const sampleAppts = [
      { idx: 0, doc: doctors[0], date: today, time: '09:00', status: 'Completed', reason: 'Persistent cough and fever follow-up' },
      { idx: 1, doc: doctors[3] ?? doctors[0], date: today, time: '09:40', status: 'Checked In', reason: 'Routine antenatal checkup' },
      { idx: 2, doc: doctors[1] ?? doctors[0], date: today, time: '10:20', status: 'Confirmed', reason: 'Blood pressure medication review' },
      { idx: 3, doc: doctors[2] ?? doctors[0], date: today, time: '11:00', status: 'Scheduled', reason: 'Pediatric immunization & wellness check' },
      { idx: 4, doc: doctors[0], date: tomorrow, time: '09:20', status: 'Scheduled', reason: 'General outpatient consultation' },
      { idx: 5, doc: doctors[1] ?? doctors[0], date: tomorrow, time: '10:00', status: 'Confirmed', reason: 'Follow-up laboratory results review' },
    ];

    for (const a of sampleAppts) {
      const apptCode = await generateAppointmentCode(tx, a.date);
      await tx.execute(
        `INSERT INTO appointments (
          appointment_code, patient_id, department_id, doctor_id,
          appointment_date, appointment_time, duration_minutes, reason_for_visit,
          status, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 20, ?, ?, ?, ?, ?)`,
        [
          apptCode,
          patientIds[a.idx],
          a.doc.department_id,
          a.doc.id,
          a.date,
          a.time,
          a.reason,
          a.status,
          anyStaff.id,
          nowDt,
          nowDt,
        ]
      );
    }
  });

  console.log('Successfully seeded 6 sample patients and 6 sample appointments.');
  await db.close();
}

runDemoSeed().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});
