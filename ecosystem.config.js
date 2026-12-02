// PM2 entrypoint. Always starts index.js (the supervisor), never Aliya.js directly.
// The memory backstop follows the host: small Render/Railway containers must not
// wait for a 700M restart when the container limit is only 512M.
const fs = require("fs");
const os = require("os");

function memLimitMB() {
	let limit = os.totalmem();
	let known = false;
	const explicit = Number(process.env.ALIYA_MEM_LIMIT_MB || process.env.MEMORY_LIMIT || process.env.MEM_LIMIT_MB);
	if (Number.isFinite(explicit) && explicit > 0 && explicit * 1048576 < limit) {
		limit = explicit * 1048576;
		known = true;
	}
	for (const file of ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"]) {
		try {
			const raw = fs.readFileSync(file, "utf8").trim();
			const value = Number(raw);
			if (raw !== "max" && Number.isFinite(value) && value > 0 && value < limit) {
				limit = value;
				known = true;
			}
		}
		catch (e) { /* not a container */ }
	}
	const cloud = process.env.RENDER || process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_SERVICE_ID;
	if (!known && cloud && limit > 1024 * 1048576) limit = 512 * 1048576;
	return Math.floor(limit / 1048576);
}

const limitMB = memLimitMB();
const maxMemoryMB = limitMB > 0 && limitMB < 4096
	? Math.min(600, Math.max(300, Math.floor(limitMB * 0.8)))
	: 700;

module.exports = {
  apps: [{
    name: "bot1",
    script: "index.js",
    cwd: __dirname,
    instances: 1,
    exec_mode: "fork",
    autorestart: true,
    watch: false,
    max_memory_restart: `${maxMemoryMB}M`,
    env: {
      NODE_ENV: "production",
      PORT: process.env.PORT || 8080
    },
    error_file: "logs/pm2-error.log",
    out_file: "logs/pm2-out.log",
    log_date_format: "YYYY-MM-DD HH:mm:ss Z"
  }]
};
