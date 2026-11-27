type LogFields = Readonly<Record<string, string | number | boolean | null>>;

function write(level: "info" | "warn" | "error", message: string, fields: LogFields = {}): void {
  const record = { timestamp: new Date().toISOString(), level, message, ...fields };
  const line = JSON.stringify(record);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export const logger = {
  info: (message: string, fields?: LogFields): void => write("info", message, fields),
  warn: (message: string, fields?: LogFields): void => write("warn", message, fields),
  error: (message: string, fields?: LogFields): void => write("error", message, fields),
};
