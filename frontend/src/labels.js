// All text shown in the UI, in one place.
// The UI is in English for now. Switching to Bulgarian later means translating this file only.

export const labels = {
  appName: 'Pomogni Dnes',
  skipToContent: 'Skip to main content',
  loading: 'Loading…',
  // How dates are written, e.g. "27 Nov 2026". 'bg-BG' would give "27.11.2026 г.".
  dateLocale: 'en-GB',

  // The values the backend uses, and how they are shown.
  helpReasons: {
    company: 'Company',
    shopping: 'Shopping',
    prepared_food: 'Prepared food',
  },
  statuses: {
    new: 'New',
    exported: 'Exported',
  },
  // Full day names, so screen readers read them clearly.
  days: {
    mon: 'Monday',
    tue: 'Tuesday',
    wed: 'Wednesday',
    thu: 'Thursday',
    fri: 'Friday',
    sat: 'Saturday',
    sun: 'Sunday',
  },

  form: {
    requiredNote: 'Fields marked * are required.',
    fullName: 'Full name',
    address: 'Address',
    city: 'City',
    phone: 'Phone',
    phoneHint: 'Optional. Digits, spaces and + - ( ) only.',
    helpReasons: 'Help needed',
    helpReasonsHint: 'Choose at least one.',
    schedule: 'When visits are welcome',
    scheduleHint: 'Weekly time slots. Leave empty if not known yet.',
    slot: (n) => `Time slot ${n}`,
    day: 'Day',
    from: 'From',
    to: 'To',
    addSlot: 'Add time slot',
    removeSlot: 'Remove',
    removeSlotLabel: (n) => `Remove time slot ${n}`,
    notes: 'Notes',
    consent: 'Consent given',
    consentHint: 'Consent is collected by the partner NGOs and reported to the law department.',
    consentLabel: 'Consent',
    consentNotRecorded: 'Not yet recorded',
    consentGiven: 'Given',
    consentNotGiven: 'Not yet given',
    consentStaffOnly: 'Only staff can change consent.',
    status: 'Status',
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    saved: 'Record saved.',
    fixErrors: 'Some fields need correcting. See the messages below.',
    notFound: 'This record does not exist, or you do not have access to it.',
    loadError: 'The record could not be loaded.',
    saveFailed: 'The record could not be saved. Please try again.',
    serverUnreachable: 'The server could not be reached. Check your connection and try again.',
    errors: {
      fullNameRequired: 'Enter the full name.',
      addressRequired: 'Enter the address.',
      cityRequired: 'Enter the city.',
      helpReasonsRequired: 'Choose at least one kind of help.',
      phoneCharacters: 'Use only digits, spaces and + - ( ).',
      tooLong: (max) => `Use at most ${max} characters.`,
      startRequired: 'Enter the start time.',
      endRequired: 'Enter the end time.',
      endBeforeStart: 'The end time must be after the start time.',
    },
  },

  records: {
    newRecord: 'New record',
    filtersLabel: 'Filter records',
    city: 'City',
    allCities: 'All cities',
    helpReason: 'Help reason',
    anyHelpReason: 'Any help reason',
    status: 'Status',
    anyStatus: 'Any status',
    name: 'Name contains',
    search: 'Search',
    clear: 'Clear filters',
    count: (n) => (n === 1 ? '1 record' : `${n} records`),
    empty: 'No records match these filters.',
    loadError: 'The records could not be loaded.',
    retry: 'Try again',
    tableCaption: 'Pensioner records, newest first',
    columns: {
      name: 'Name',
      city: 'City',
      helpReasons: 'Help reasons',
      status: 'Status',
      createdAt: 'Created',
      createdBy: 'Entered by',
      actions: 'Actions',
    },
    edit: 'Edit',
    // The Edit button's name for screen readers: "Edit Иван Петров", not just "Edit".
    editLabel: (name) => `Edit ${name}`,
  },

  nav: {
    // Read by screen readers as "Main navigation".
    label: 'Main',
    records: 'Records',
    export: 'Export',
  },

  roles: {
    volunteer: 'Volunteer',
    staff: 'Staff',
  },

  header: {
    logout: 'Log out',
  },

  pages: {
    records: 'Records',
    newRecord: 'New record',
    editRecord: 'Edit record',
    export: 'Export',
    login: 'Log in',
    notFound: 'Page not found',
    forbidden: 'Not available',
  },

  login: {
    username: 'User name',
    password: 'Password',
    submit: 'Log in',
    submitting: 'Logging in…',
    usernameRequired: 'Enter your user name.',
    passwordRequired: 'Enter your password.',
    wrongCredentials: 'The user name or password is not correct.',
    serverUnreachable: 'The server could not be reached. Check your connection and try again.',
    failed: 'Logging in did not work. Please try again.',
    sessionExpired: 'Your session has expired. Please log in again.',
    loggedOut: 'You have logged out.',
  },

  export: {
    intro: 'Download the records that match the filters, as a file for the sourcing department.',
    rules:
      'All matching records are exported, also those without consent (the file has a consent column). ' +
      'The exported records are then marked as "Exported".',
    formLabel: 'Export options',
    format: 'File format',
    xlsx: 'Excel (.xlsx), for people',
    csv: 'CSV, for other systems',
    download: 'Download export',
    exporting: 'Exporting…',
    done: (count, filename) =>
      `${count === 1 ? '1 record' : `${count} records`} exported to ${filename}. They are now marked as "Exported".`,
    noneMatch: 'No records match these filters. Nothing was exported.',
    failed: 'The export did not work. Please try again.',
    serverUnreachable: 'The server could not be reached. Check your connection and try again.',
  },

  delete: {
    title: 'Delete this record',
    hint: 'Only for records that are no longer needed, for example when the person has died.',
    open: 'Delete record…',
    dialogTitle: 'Delete this record?',
    // "Delete the record of <name> (<city>)? This cannot be undone."
    questionStart: 'Delete the record of',
    questionEnd: '? This cannot be undone.',
    confirm: 'Delete record',
    deleting: 'Deleting…',
    cancel: 'Cancel',
    deleted: 'Record deleted.',
    failed: 'The record could not be deleted. Please try again.',
    notFound: 'This record no longer exists.',
    serverUnreachable: 'The server could not be reached. Check your connection and try again.',
  },

  notFound: {
    text: 'There is no page at this address.',
    backToRecords: 'Go to the records list',
  },

  forbidden: {
    text: 'This page is only available to staff.',
  },
}
