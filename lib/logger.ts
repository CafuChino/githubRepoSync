import * as log from "jsr:@std/log";

await log.setup({
    handlers: {
        console: new log.ConsoleHandler("DEBUG", {
            formatter:log.formatters.jsonFormatter,
        }),
        file: new log.FileHandler("DEBUG", {
            filename: "sync-repo.log",
            formatter: log.formatters.jsonFormatter,
        }),
    },
    loggers: {
        "sync-repo": { level: "DEBUG", handlers: ["console", "file"] },
    },
});
const logger = log.getLogger('sync-repo');
logger.info("Logger initialized");
export default logger;