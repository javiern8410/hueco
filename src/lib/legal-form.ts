/** The business's legal data, as the forms send it. */
export const legalValues = (values: Record<string, string>) => ({
  legalName: values.legalName ?? "",
  taxId: values.taxId ?? "",
  legalAddress: values.legalAddress ?? "",
  privacyEmail: values.privacyEmail ?? "",
  legalExtra: values.legalExtra ?? "",
  dpoContact: values.dpoContact ?? "",
  retentionMonths: values.retentionMonths ?? "",
});
