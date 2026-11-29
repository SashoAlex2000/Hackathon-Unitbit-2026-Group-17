// Synthetic data for the mock API (npm run dev:mock). No real people.
// Phone numbers contain "000", so they can't belong to anyone.

// Every mock user logs in with this password.
export const MOCK_PASSWORD = 'demo'

// The same user names as the backend's seed accounts.
export const mockUsers = [
  { id: 1, username: 'staff', full_name: 'Елица Маринова', role: 'staff' },
  { id: 2, username: 'volunteer1', full_name: 'Борис Ангелов', role: 'volunteer' },
  { id: 3, username: 'volunteer2', full_name: 'Десислава Петрова', role: 'volunteer' },
]

const [staff, volunteer1, volunteer2] = mockUsers.map(({ id, username, full_name }) => ({ id, username, full_name }))

// Fills in the fields every record has, so the list below only shows what differs.
function record(id, createdBy, createdAt, fields) {
  return {
    id,
    phone: null,
    schedule: [],
    notes: null,
    consent_given: true,
    status: 'new',
    ...fields,
    created_by: createdBy,
    updated_by: createdBy,
    created_at: createdAt,
    updated_at: createdAt,
  }
}

export const mockPensioners = [
  record(1, volunteer1, '2026-10-02T09:15:00Z', {
    full_name: 'Иван Петров Георгиев',
    address: 'ул. Шипка 12, ет. 3, ап. 7',
    city: 'София',
    phone: '02 000 0101',
    help_reasons: ['company', 'shopping'],
    schedule: [
      { day: 'mon', start: '10:00', end: '12:00' },
      { day: 'thu', start: '15:00', end: '17:00' },
    ],
    notes: 'Живее сам, синът му е в чужбина.',
  }),
  record(2, volunteer1, '2026-10-06T11:40:00Z', {
    full_name: 'Мария Стоянова Димитрова',
    address: 'ул. Капитан Райчо 45',
    city: 'Пловдив',
    phone: '032 000 112',
    help_reasons: ['prepared_food'],
    schedule: [{ day: 'tue', start: '11:00', end: '13:00' }],
    status: 'exported',
  }),
  record(3, volunteer2, '2026-10-09T08:05:00Z', {
    full_name: 'Георги Николов Тодоров',
    address: 'бул. Приморски 88, вх. В',
    city: 'Варна',
    phone: '052 000 205',
    help_reasons: ['shopping'],
    schedule: [
      { day: 'wed', start: '09:00', end: '11:00' },
      { day: 'fri', start: '09:00', end: '11:00' },
    ],
  }),
  record(4, volunteer2, '2026-10-15T14:20:00Z', {
    full_name: 'Елена Иванова Костова',
    address: 'ж.к. Младост 1, бл. 14, ап. 52',
    city: 'София',
    help_reasons: ['company'],
    notes: 'Ще потвърди съгласието си по телефона.',
    consent_given: false,
  }),
  record(5, volunteer1, '2026-10-21T10:00:00Z', {
    full_name: 'Стоян Димитров Илиев',
    address: 'ул. Александровска 30',
    city: 'Русе',
    phone: '082 000 341',
    help_reasons: ['prepared_food', 'shopping'],
    schedule: [{ day: 'sat', start: '10:00', end: '12:30' }],
  }),
  record(6, staff, '2026-10-27T13:30:00Z', {
    full_name: 'Пенка Атанасова Маринова',
    address: 'ул. Богориди 7',
    city: 'Бургас',
    phone: '056 000 418',
    help_reasons: ['company'],
    schedule: [{ day: 'sun', start: '16:00', end: '18:00' }],
    status: 'exported',
  }),
  // A likely duplicate of record 1, entered by another volunteer.
  record(7, volunteer2, '2026-11-03T09:50:00Z', {
    full_name: 'иван петров  георгиев',
    address: 'ул. Шипка 12',
    city: 'софия',
    phone: '02 000 0101',
    help_reasons: ['company'],
    notes: 'Съседката му се обади в офиса.',
  }),
  record(8, volunteer2, '2026-11-10T15:10:00Z', {
    full_name: 'Радка Василева Петкова',
    address: 'ул. Никола Габровски 3',
    city: 'Велико Търново',
    phone: '062 000 577',
    help_reasons: ['shopping', 'prepared_food'],
    schedule: [{ day: 'thu', start: '10:00', end: '11:00' }],
  }),
  record(9, volunteer1, '2026-11-18T12:00:00Z', {
    full_name: 'Тодор Христов Янков',
    address: 'ул. Дойран 21',
    city: 'Плевен',
    help_reasons: ['company'],
  }),
  record(10, staff, '2026-11-25T08:30:00Z', {
    full_name: 'Николина Георгиева Добрева',
    address: 'бул. Цар Симеон Велики 112',
    city: 'Стара Загора',
    phone: '042 000 690',
    help_reasons: ['prepared_food'],
    schedule: [
      { day: 'mon', start: '12:00', end: '13:00' },
      { day: 'wed', start: '12:00', end: '13:00' },
    ],
  }),
]
