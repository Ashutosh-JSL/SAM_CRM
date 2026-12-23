export function getDarwinFullNameExpression(alias: string): string {
  return `
    COALESCE(
      NULLIF(LTRIM(RTRIM(${alias}.Full_Name)), N''),
      NULLIF(LTRIM(RTRIM(CONCAT(
        COALESCE(${alias}.First_Name + ' ', ''),
        COALESCE(${alias}.Middle_Name + ' ', ''),
        COALESCE(${alias}.Last_Name, '')
      ))), N'')
    )
  `;
}

export function getQualityRolePredicate(
  roleAuthAlias: string,
  roleMasterAlias: string,
): string {
  return `(${roleAuthAlias}.Role_ID = 5 OR LOWER(LTRIM(RTRIM(${roleMasterAlias}.Role_Desc))) = N'quality')`;
}

export function getInstrumentationRolePredicate(
  roleAuthAlias: string,
  roleMasterAlias: string,
): string {
  return `(${roleAuthAlias}.Role_ID = 6 OR LOWER(LTRIM(RTRIM(${roleMasterAlias}.Role_Desc))) IN (N'instrumentation', N'instrumentation team'))`;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
