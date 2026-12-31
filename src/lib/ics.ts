// Xuat & nhap tep lich chuan RFC 5545 (.ics) ho tro line unfolding va quy doi UTC sang gio Viet Nam (UTC+7)
export interface ParsedIcsEvent {
  date: string;
  time: string;
  title: string;
  note: string;
}

export interface IcsExportMilestone {
  id: string;
  title: string;
  target_date: string;
}

export interface IcsExportMarker {
  id: string;
  date: string;
  time: string;
  title: string;
  note?: string;
}

function escapeIcsText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function unescapeIcsText(s: string): string {
  return s
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function parseDtStart(rawVal: string): { date: string; time: string } | null {
  const val = rawVal.trim();
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(val);
  if (dateOnly) {
    return { date: `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`, time: "09:00" };
  }
  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(val);
  if (!dtMatch) return null;
  const [, y, m, d, hh, mm, ss, z] = dtMatch;
  if (z === "Z") {
    const utcMs = Date.UTC(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss),
    );
    const vn = new Date(utcMs + 7 * 3600 * 1000);
    const iso = `${vn.getUTCFullYear()}-${String(vn.getUTCMonth() + 1).padStart(2, "0")}-${String(vn.getUTCDate()).padStart(2, "0")}`;
    const time = `${String(vn.getUTCHours()).padStart(2, "0")}:${String(vn.getUTCMinutes()).padStart(2, "0")}`;
    return { date: iso, time };
  }
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

export function parseIcsEvents(content: string): ParsedIcsEvent[] {
  // Gop cac dong bi gap theo chuan RFC 5545
  const unfolded = content.replace(/\r?\n[ \t]/g, "");
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  let inEvent = false;
  let summary = "";
  let dtStartRaw = "";
  let location = "";
  let description = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "BEGIN:VEVENT") {
      inEvent = true;
      summary = "";
      dtStartRaw = "";
      location = "";
      description = "";
      continue;
    }
    if (line === "END:VEVENT" && inEvent) {
      inEvent = false;
      const parsedDt = parseDtStart(dtStartRaw);
      if (parsedDt && summary) {
        const noteParts = [location ? `Địa điểm: ${location}` : "", description]
          .filter(Boolean)
          .join(" • ");
        events.push({
          date: parsedDt.date,
          time: parsedDt.time,
          title: summary,
          note: noteParts,
        });
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(":");
    if (colonIdx <= 0) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const keyName = keyPart.split(";")[0];
    const value = line.slice(colonIdx + 1);

    if (keyName === "SUMMARY") summary = unescapeIcsText(value);
    else if (keyName === "DTSTART") dtStartRaw = value;
    else if (keyName === "LOCATION") location = unescapeIcsText(value);
    else if (keyName === "DESCRIPTION") description = unescapeIcsText(value);
  }

  return events;
}

export function buildIcsCalendar(
  milestones: IcsExportMilestone[],
  markers: IcsExportMarker[],
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PlanFlow//Desktop//VI",
    ...milestones.flatMap((m) => [
      "BEGIN:VEVENT",
      `UID:${m.id}@planflow`,
      `DTSTART;VALUE=DATE:${m.target_date.replace(/-/g, "")}`,
      `SUMMARY:${escapeIcsText(m.title)}`,
      "END:VEVENT",
    ]),
    ...markers.flatMap((mk) => {
      const dateCompact = mk.date.replace(/-/g, "");
      const timeCompact = mk.time ? mk.time.replace(":", "") : "";
      const dtLine =
        /^\d{4}$/.test(timeCompact)
          ? `DTSTART:${dateCompact}T${timeCompact}00`
          : `DTSTART;VALUE=DATE:${dateCompact}`;
      const rows = [
        "BEGIN:VEVENT",
        `UID:${mk.id}@planflow`,
        dtLine,
        `SUMMARY:${escapeIcsText(mk.title)}`,
      ];
      if (mk.note?.trim()) {
        rows.push(`DESCRIPTION:${escapeIcsText(mk.note)}`);
      }
      rows.push("END:VEVENT");
      return rows;
    }),
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}
