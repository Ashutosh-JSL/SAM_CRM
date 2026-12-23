import {
  formatEmployee,
  HIGH_VARIANCE_THRESHOLD_KG,
  isReportingApprovalRequired,
  normalizeDateRangeKeys,
  resolveEntryToleranceKg,
  splitEntryDateTime,
  type FilterOption,
  type WeightEntryRecord,
} from '@/app/lib/weightEntries';

export type ExcelCellValue = string | number | null | undefined;

export type ExcelColumn<Row> = {
  header: string;
  format?: 'text' | 'integer' | 'decimal';
  getValue: (row: Row) => ExcelCellValue;
};

export type ExcelFilterDescriptor = {
  label: string;
  value: string | null | undefined;
};

export type ExcelExportContext = {
  totalCount?: number;
  filters?: ExcelFilterDescriptor[];
};

export function formatExcelDateRange(
  startDate: Date | undefined,
  endDate: Date | undefined,
): string {
  const { startKey, endKey } = normalizeDateRangeKeys(startDate, endDate);
  if (startKey && endKey) {
    return startKey === endKey ? startKey : `${startKey} to ${endKey}`;
  }
  if (startKey) {
    return `From ${startKey}`;
  }
  if (endKey) {
    return `Up to ${endKey}`;
  }
  return '';
}

export function resolveExcelFilterLabel(
  options: FilterOption[],
  selectedValue: string,
): string {
  if (!selectedValue) {
    return '';
  }
  return (
    options.find((option) => option.value === selectedValue)?.label ??
    selectedValue
  );
}

function buildReportSummaryText(
  reportTitle: string,
  filteredCount: number,
  context?: ExcelExportContext,
): string {
  const totalCount = context?.totalCount;
  const countLabel =
    typeof totalCount === 'number' && totalCount !== filteredCount
      ? `${filteredCount} of ${totalCount} records`
      : `${filteredCount} ${filteredCount === 1 ? 'record' : 'records'}`;

  const activeFilters = (context?.filters ?? [])
    .map((item) => ({
      label: item.label.trim(),
      value: item.value?.trim() ?? '',
    }))
    .filter((item) => item.label && item.value);

  const filterText =
    activeFilters.length > 0
      ? activeFilters.map((item) => `${item.label}: ${item.value}`).join(' | ')
      : 'Filters: All records (none applied)';

  const now = new Date();
  const exportedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return `${reportTitle} (${countLabel}) — ${filterText} — Exported: ${exportedAt}`;
}

type ZipEntryInput = {
  name: string;
  data: Uint8Array;
};

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: ZipEntryInput[]): ArrayBuffer {
  const encoder = new TextEncoder();
  const prepared = entries.map((entry) => ({
    nameBytes: encoder.encode(entry.name),
    data: entry.data,
    crc: crc32(entry.data),
    offset: 0,
  }));

  let localSize = 0;
  let centralSize = 0;
  for (const item of prepared) {
    item.offset = localSize;
    localSize += 30 + item.nameBytes.length + item.data.length;
    centralSize += 46 + item.nameBytes.length;
  }

  const totalSize = localSize + centralSize + 22;
  const buffer = new ArrayBuffer(totalSize);
  const out = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Valid fixed DOS timestamp (2025-01-01 00:00:00) so Windows/Excel never flags zeroed timestamps.
  const dosTime = 0;
  const dosDate = 0x5a21;
  const utf8Flag = 0x0800;

  let cursor = 0;
  for (const item of prepared) {
    view.setUint32(cursor, 0x04034b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, utf8Flag, true);
    view.setUint16(cursor + 8, 0, true);
    view.setUint16(cursor + 10, dosTime, true);
    view.setUint16(cursor + 12, dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.data.length, true);
    view.setUint32(cursor + 22, item.data.length, true);
    view.setUint16(cursor + 26, item.nameBytes.length, true);
    view.setUint16(cursor + 28, 0, true);
    cursor += 30;
    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
    out.set(item.data, cursor);
    cursor += item.data.length;
  }

  const centralStart = cursor;
  for (const item of prepared) {
    view.setUint32(cursor, 0x02014b50, true);
    view.setUint16(cursor + 4, 20, true);
    view.setUint16(cursor + 6, 20, true);
    view.setUint16(cursor + 8, utf8Flag, true);
    view.setUint16(cursor + 10, 0, true);
    view.setUint16(cursor + 12, dosTime, true);
    view.setUint16(cursor + 14, dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.data.length, true);
    view.setUint32(cursor + 24, item.data.length, true);
    view.setUint16(cursor + 28, item.nameBytes.length, true);
    view.setUint16(cursor + 30, 0, true);
    view.setUint16(cursor + 32, 0, true);
    view.setUint16(cursor + 34, 0, true);
    view.setUint16(cursor + 36, 0, true);
    view.setUint32(cursor + 38, 0, true);
    view.setUint32(cursor + 42, item.offset, true);
    cursor += 46;
    out.set(item.nameBytes, cursor);
    cursor += item.nameBytes.length;
  }

  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralSize, true);
  view.setUint32(cursor + 16, centralStart, true);
  view.setUint16(cursor + 20, 0, true);

  return buffer;
}

function escapeXmlText(raw: string): string {
  // Strip XML 1.0 disallowed control characters before escaping entities.
  const sanitized = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  return sanitized
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim() || 'Sheet1';
  return cleaned.slice(0, 31);
}

function columnIndexToName(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E3A5F"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A5F"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF3F9"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFDCE2EA"/></left>
      <right style="thin"><color rgb="FFDCE2EA"/></right>
      <top style="thin"><color rgb="FFDCE2EA"/></top>
      <bottom style="thin"><color rgb="FFDCE2EA"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="2" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

function buildWorksheetXml<Row>(
  columns: ExcelColumn<Row>[],
  rows: Row[],
  summaryText: string,
): string {
  const maxWidths = columns.map((col) => Math.max(10, col.header.length + 3));
  const rowXmlParts: string[] = [];
  const lastCol = columnIndexToName(Math.max(0, columns.length - 1));

  // Row 1: Report title and active filter summary merged across all exported columns.
  const summaryCells = columns
    .map((_, colIdx) => {
      const ref = `${columnIndexToName(colIdx)}1`;
      if (colIdx === 0) {
        return `<c r="${ref}" t="inlineStr" s="4"><is><t xml:space="preserve">${escapeXmlText(summaryText)}</t></is></c>`;
      }
      return `<c r="${ref}" s="4"/>`;
    })
    .join('');
  rowXmlParts.push(`<row r="1" ht="28" customHeight="1">${summaryCells}</row>`);

  // Row 2: Column headers.
  const headerCells = columns
    .map((col, colIdx) => {
      const ref = `${columnIndexToName(colIdx)}2`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXmlText(col.header)}</t></is></c>`;
    })
    .join('');
  rowXmlParts.push(`<row r="2" ht="22" customHeight="1">${headerCells}</row>`);

  rows.forEach((row, rowIdx) => {
    const excelRow = rowIdx + 3;
    const cellsXml = columns
      .map((col, colIdx) => {
        const ref = `${columnIndexToName(colIdx)}${excelRow}`;
        const rawValue = col.getValue(row);

        if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
          const textLen =
            col.format === 'decimal'
              ? rawValue.toFixed(2).length
              : String(rawValue).length;
          maxWidths[colIdx] = Math.min(
            42,
            Math.max(maxWidths[colIdx], textLen + 3),
          );
          const styleId = col.format === 'decimal' ? 3 : 2;
          return `<c r="${ref}" s="${styleId}"><v>${rawValue}</v></c>`;
        }

        const strValue =
          rawValue === null || rawValue === undefined ? '' : String(rawValue);
        maxWidths[colIdx] = Math.min(
          42,
          Math.max(maxWidths[colIdx], strValue.length + 3),
        );
        return `<c r="${ref}" t="inlineStr" s="2"><is><t xml:space="preserve">${escapeXmlText(strValue)}</t></is></c>`;
      })
      .join('');

    rowXmlParts.push(`<row r="${excelRow}">${cellsXml}</row>`);
  });

  const colsXml = maxWidths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  const lastRow = Math.max(2, rows.length + 2);
  const mergeCellsXml =
    columns.length > 1
      ? `\n  <mergeCells count="1"><mergeCell ref="A1:${lastCol}1"/></mergeCells>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowXmlParts.join('')}</sheetData>
  <autoFilter ref="A2:${lastCol}${lastRow}"/>${mergeCellsXml}
</worksheet>`;
}

/** Downloads filtered table rows as a native OOXML (.xlsx) Excel workbook. */
export function downloadExcelWorkbook<Row>({
  filePrefix,
  sheetName,
  reportTitle,
  columns,
  rows,
  context,
}: {
  filePrefix: string;
  sheetName: string;
  reportTitle?: string;
  columns: ExcelColumn<Row>[];
  rows: Row[];
  context?: ExcelExportContext;
}) {
  const encoder = new TextEncoder();
  const safeSheetName = sanitizeSheetName(sheetName);
  const summaryText = buildReportSummaryText(
    reportTitle || sheetName,
    rows.length,
    context,
  );

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXmlText(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipBuffer = buildZipArchive([
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: encoder.encode(workbookRelsXml),
    },
    { name: 'xl/styles.xml', data: encoder.encode(buildStylesXml()) },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: encoder.encode(buildWorksheetXml(columns, rows, summaryText)),
    },
  ]);

  const blob = new Blob([zipBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const now = new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filePrefix}-${dateStamp}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toNumberOrText(value: number | string | null | undefined): ExcelCellValue {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : String(value);
}

function buildCommonEntryColumns(
  fallbackToleranceKg = HIGH_VARIANCE_THRESHOLD_KG,
): ExcelColumn<WeightEntryRecord>[] {
  return [
    { header: 'Entry ID', format: 'integer', getValue: (row) => row.EntryID },
    {
      header: 'Date',
      getValue: (row) => splitEntryDateTime(row.EntryDate).date,
    },
    {
      header: 'Time',
      getValue: (row) => splitEntryDateTime(row.EntryDate).time,
    },
    { header: 'Shift', getValue: (row) => row.ShiftName ?? '' },
    { header: 'Work Center', getValue: (row) => row.WorkCenterName ?? '' },
    { header: 'Function', getValue: (row) => row.FunctionName ?? '' },
    {
      header: 'Standard (kg)',
      format: 'decimal',
      getValue: (row) => toNumberOrText(row.StandardWeight),
    },
    {
      header: 'Observed (kg)',
      format: 'decimal',
      getValue: (row) => toNumberOrText(row.ActualWeight),
    },
    {
      header: 'Tolerance (kg)',
      format: 'decimal',
      getValue: (row) => resolveEntryToleranceKg(row, fallbackToleranceKg),
    },
    {
      header: 'Difference (kg)',
      format: 'decimal',
      getValue: (row) => toNumberOrText(row.WeightDifference),
    },
  ];
}

export function exportWeightEntriesExcel(
  rows: WeightEntryRecord[],
  toleranceKg: number,
  context?: ExcelExportContext & { reportTitle?: string },
) {
  downloadExcelWorkbook({
    filePrefix: 'weight-entries',
    sheetName: 'Weight Entries',
    reportTitle: context?.reportTitle || 'Weight Entries Report',
    rows,
    context,
    columns: [
      ...buildCommonEntryColumns(toleranceKg),
      {
        header: 'Entered By',
        getValue: (row) =>
          formatEmployee(row.EnteredBy ?? row.CrBy, row.EnteredByName ?? row.CrByName),
      },
      { header: 'Department', getValue: (row) => row.DepartmentName ?? '' },
      {
        header: 'Reporting Officer',
        getValue: (row) =>
          formatEmployee(row.ReportingEmployeeCode, row.ReportingName),
      },
      {
        header: 'Quality Sign By',
        getValue: (row) =>
          formatEmployee(row.QualitySignBy, row.QualitySignByName),
      },
      {
        header: 'Quality Status',
        getValue: (row) =>
          row.QualityApprovalStatus?.trim() ||
          (row.QualitySignBy ? 'Pending' : 'Not assigned'),
      },
      {
        header: 'Quality Remark',
        getValue: (row) => row.QualityApprovalRemark ?? '',
      },
      {
        header: 'Quality Reviewed At',
        getValue: (row) => row.QualityApprovalDt ?? '',
      },
      {
        header: 'Reporting Status',
        getValue: (row) =>
          isReportingApprovalRequired(row, toleranceKg)
            ? row.ReportingApprovalStatus?.trim() || 'Pending'
            : row.ReportingApprovalStatus?.trim() || 'Not required',
      },
      {
        header: 'Reporting Remark',
        getValue: (row) => row.ReportingApprovalRemark ?? '',
      },
      {
        header: 'Reporting Reviewed At',
        getValue: (row) => row.ReportingApprovalDt ?? '',
      },
      {
        header: 'Instrumentation Status',
        getValue: (row) => row.InstrumentationStatus?.trim() || 'Not required',
      },
      {
        header: 'Instrumentation By',
        getValue: (row) =>
          row.InstrumentationBy
            ? formatEmployee(row.InstrumentationBy, row.InstrumentationByName)
            : '',
      },
      {
        header: 'Instrumentation Remark',
        getValue: (row) => row.InstrumentationRemark ?? '',
      },
      {
        header: 'Instrumentation Updated At',
        getValue: (row) => row.InstrumentationDt ?? '',
      },
      { header: 'Entry Remark', getValue: (row) => row.Remark ?? '' },
    ],
  });
}

export function exportQualitySamplesExcel(
  rows: WeightEntryRecord[],
  context?: ExcelExportContext & { toleranceKg?: number },
) {
  downloadExcelWorkbook({
    filePrefix: 'quality-approval',
    sheetName: 'Quality Approval',
    reportTitle: 'Quality Approval Queue',
    rows,
    context,
    columns: [
      ...buildCommonEntryColumns(context?.toleranceKg),
      {
        header: 'Entered By',
        getValue: (row) => formatEmployee(row.EnteredBy, row.EnteredByName),
      },
      {
        header: 'Operation Sign By',
        getValue: (row) =>
          formatEmployee(row.OperationSignBy, row.OperationSignByName),
      },
      { header: 'Entry Remark', getValue: (row) => row.Remark ?? '' },
      {
        header: 'Quality Status',
        getValue: (row) =>
          row.QualityApprovalStatus === 'Approved' ||
          row.QualityApprovalStatus === 'Rejected'
            ? row.QualityApprovalStatus
            : 'Pending',
      },
      {
        header: 'Quality Remark',
        getValue: (row) => row.QualityApprovalRemark ?? '',
      },
      {
        header: 'Reviewed Date',
        getValue: (row) => row.QualityApprovalDt ?? '',
      },
    ],
  });
}

export function exportReportingApprovalExcel(
  rows: WeightEntryRecord[],
  context?: ExcelExportContext & { toleranceKg?: number },
) {
  downloadExcelWorkbook({
    filePrefix: 'reporting-approval',
    sheetName: 'Reporting Approval',
    reportTitle: 'Reporting Approval Queue',
    rows,
    context,
    columns: [
      ...buildCommonEntryColumns(context?.toleranceKg),
      {
        header: 'Entered By',
        getValue: (row) =>
          formatEmployee(row.EnteredBy ?? row.CrBy, row.EnteredByName ?? row.CrByName),
      },
      { header: 'Department', getValue: (row) => row.DepartmentName ?? '' },
      {
        header: 'Quality Sign By',
        getValue: (row) =>
          formatEmployee(row.QualitySignBy, row.QualitySignByName),
      },
      {
        header: 'Quality Status',
        getValue: (row) =>
          row.QualityApprovalStatus?.trim() ||
          (row.QualitySignBy ? 'Pending' : 'Not assigned'),
      },
      {
        header: 'Instrumentation Status',
        getValue: (row) => row.InstrumentationStatus?.trim() || 'Not required',
      },
      {
        header: 'Instrumentation Remark',
        getValue: (row) => row.InstrumentationRemark ?? '',
      },
      { header: 'Entry Remark', getValue: (row) => row.Remark ?? '' },
      {
        header: 'Reporting Status',
        getValue: (row) =>
          row.ReportingApprovalStatus === 'Approved' ||
          row.ReportingApprovalStatus === 'Rejected'
            ? row.ReportingApprovalStatus
            : 'Pending',
      },
      {
        header: 'Reporting Remark',
        getValue: (row) => row.ReportingApprovalRemark ?? '',
      },
      {
        header: 'Reviewed Date',
        getValue: (row) => row.ReportingApprovalDt ?? '',
      },
    ],
  });
}

export function exportInstrumentationExcel(
  rows: WeightEntryRecord[],
  toleranceKg: number,
  context?: ExcelExportContext,
) {
  downloadExcelWorkbook({
    filePrefix: 'instrumentation-rectification',
    sheetName: 'Instrumentation',
    reportTitle: 'Instrumentation Rectification Queue',
    rows,
    context,
    columns: [
      ...buildCommonEntryColumns(toleranceKg),
      {
        header: 'Entered By',
        getValue: (row) => formatEmployee(row.EnteredBy, row.EnteredByName),
      },
      {
        header: 'Reporting Review',
        getValue: (row) =>
          isReportingApprovalRequired(row, toleranceKg)
            ? row.ReportingApprovalStatus?.trim() || 'Pending'
            : 'Not required',
      },
      {
        header: 'Quality Review',
        getValue: (row) => row.QualityApprovalStatus?.trim() || 'Pending',
      },
      {
        header: 'Instrumentation Status',
        getValue: (row) =>
          row.InstrumentationStatus === 'Rectified' ? 'Rectified' : 'Pending',
      },
      {
        header: 'Updated By',
        getValue: (row) =>
          row.InstrumentationBy
            ? formatEmployee(row.InstrumentationBy, row.InstrumentationByName)
            : '',
      },
      {
        header: 'Updated At',
        getValue: (row) => row.InstrumentationDt ?? '',
      },
      { header: 'Entry Remark', getValue: (row) => row.Remark ?? '' },
      {
        header: 'Rectification Remark',
        getValue: (row) => row.InstrumentationRemark ?? '',
      },
    ],
  });
}
