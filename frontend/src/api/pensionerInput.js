// The fields the backend accepts when a record is created or updated (its PensionerIn schema).
// The backend rejects ANY other field with a 422. A record loaded for editing also has
// id, status, created_by, timestamps, ..., so it is reduced to these fields before sending.
export function toPensionerInput(record) {
  return {
    full_name: record.full_name,
    address: record.address,
    city: record.city,
    phone: record.phone ?? null,
    help_reasons: record.help_reasons ?? [],
    schedule: (record.schedule ?? []).map(({ day, start, end }) => ({ day, start, end })),
    notes: record.notes ?? null,
    // Consent counts only when it was explicitly given. Anything else is sent as false.
    consent_given: record.consent_given === true,
  }
}
