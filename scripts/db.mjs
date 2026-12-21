#!/usr/bin/env node

/*
 * 数据库准备脚本。
 *
 * 用法：
 *   npm run db:setup    第一次使用：创建应用账号、数据库、.env.local，再建表
 *   npm run db:migrate  已有 .env.local 时：只重新执行表结构 SQL
 *
 * 为什么需要脚本？PostgreSQL 安装好以后只是一个「空的数据库服务」：
 *   - 还没有这个项目专用的数据库；
 *   - 还没有应用用来登录数据库的账号；
 *   - 还没有 todos 这张表。
 * 这个脚本把这三件事一次做完，并且不把密码写死在任何源文件里。
 *
 * 安全说明：
 *   - 管理员密码只在内存中用于本次连接，不会写入磁盘、不会打印到屏幕；
 *   - 应用账号的密码由脚本随机生成，只写进 .env.local（已经在 .gitignore 里忽略）；
 *   - 应用账号只有登录权限，不是超级管理员，平时查询数据库用的都是它。
 */

import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(projectRoot, ".env.local");
const migrationsDir = path.join(projectRoot, "db", "migrations");
const mode = process.argv[2] ?? "setup";

const DEFAULT_ADMIN_USER = process.env.PGADMIN_USER ?? "postgres";
const DEFAULT_ADMIN_DATABASE = process.env.PGADMIN_DATABASE ?? "postgres";
const APP_USER = process.env.TODO_DB_USER ?? "todo_app";
const APP_DATABASE = process.env.TODO_DB_NAME ?? "todo_app";

class SetupError extends Error {}

function showHelp() {
  console.log(`数据库准备脚本

  npm run db:setup    创建应用账号和数据库、写入 .env.local，然后按顺序执行 db/migrations/*.sql
  npm run db:migrate  使用 .env.local 里已有的连接信息，执行尚未应用过的增量迁移 SQL

可选环境变量：
  PGHOST / PGPORT           PostgreSQL 主机和端口（默认 localhost 和 5432）
  PGADMIN_USER              安装 PostgreSQL 时创建的管理员用户名（默认 postgres）
  PGPASSWORD                管理员密码；设置后不再交互式询问
  TODO_DB_USER / TODO_DB_NAME  应用账号和数据库名（默认都叫 todo_app）`);
}

function describeError(error) {
  if (error instanceof SetupError) {
    return error.message;
  }

  if (error && typeof error === "object") {
    const code = "code" in error ? String(error.code) : "";
    const message = "message" in error ? String(error.message) : "";

    if (code === "28P01" || code === "28000") {
      return "密码不正确，或者这个账号不允许用密码登录。\n请重新运行 npm run db:setup，输入安装 PostgreSQL 时设置的 postgres 管理员密码。";
    }

    if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ENOTFOUND") {
      return "连接不到 PostgreSQL。请确认数据库服务正在运行，并检查 PGHOST / PGPORT 是否填对。\nWindows 可以在「服务」里查看 postgresql-x64-18 是否已启动。";
    }

    if (code === "3D000") {
      return "要连接的数据库不存在。首次设置请直接运行 npm run db:setup。";
    }

    if (code === "42501") {
      return "当前账号没有足够的权限。创建数据库和账号需要使用 PostgreSQL 管理员账号（默认是 postgres）。";
    }

    if (code === "23514") {
      return "数据库约束检查没有通过，请确认待办标题去掉了首尾空白，并且长度在 1～100 字之间。";
    }

    if (message) {
      return message;
    }
  }

  return String(error);
}

function assertIdentifier(value, label) {
  if (!/^[a-z_][a-z0-9_]{0,62}$/.test(value)) {
    throw new SetupError(
      `${label}「${value}」不符合要求：只能使用小写英文字母、数字和下划线，且不能以数字开头。`,
    );
  }
}

function quoteIdentifier(value) {
  assertIdentifier(value, "名称");
  return `"${value}"`;
}

function quoteLiteral(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

function loadProjectEnv() {
  if (!existsSync(envPath)) {
    return;
  }

  if (typeof process.loadEnvFile !== "function") {
    throw new SetupError("当前 Node.js 版本太旧，无法读取 .env.local。请升级到 Node.js 20.12 或更新版本。");
  }

  try {
    // 只把 .env.local 里的值读进 process.env，不覆盖你已经手动设置的环境变量。
    process.loadEnvFile(envPath);
  } catch (error) {
    throw new SetupError(`读取 .env.local 失败：${describeError(error)}`);
  }
}

async function applyMigrations(client) {
  if (!existsSync(migrationsDir)) {
    throw new SetupError("没有找到 db/migrations 目录，无法执行数据库迁移。");
  }

  // 迁移记录表：记录每个已成功执行的 SQL 文件名，避免重复执行旧迁移。
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  const appliedResult = await client.query("SELECT version FROM schema_migrations");
  const appliedVersions = new Set(appliedResult.rows.map((row) => String(row.version)));

  let appliedCount = 0;

  for (const file of files) {
    if (appliedVersions.has(file)) {
      continue;
    }

    const sql = readFileSync(path.join(migrationsDir, file), "utf8");

    // 每个迁移文件单独包在一个事务里：SQL 执行和版本记录要么一起成功，要么一起回滚。
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
      await client.query("COMMIT");
      appliedCount += 1;
      console.log(`  ✓ 已应用迁移：${file}`);
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw new SetupError(`执行迁移 ${file} 失败：${describeError(error)}`);
    }
  }

  if (appliedCount === 0) {
    console.log(`  所有迁移已是最新（共 ${files.length} 个）。`);
  } else {
    console.log(`  本次共应用 ${appliedCount} 个迁移。`);
  }
}

async function migrateWithUrl(databaseUrl) {
  const client = new Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 5_000,
  });

  try {
    await client.connect();
    await applyMigrations(client);
  } catch (error) {
    if (error instanceof SetupError) {
      throw error;
    }
    throw new SetupError(
      `无法使用 .env.local 里的 DATABASE_URL 准备数据库：${describeError(error)}\n` +
        "如果这是第一次设置后出现的问题，可以检查 PostgreSQL 服务是否启动。\n" +
        "如果忘了应用密码，可以删除 .env.local 后重新运行 npm run db:setup（会生成新密码，不会删除已有待办）。",
    );
  } finally {
    await client.end().catch(() => {});
  }
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
      reject(
        new SetupError(
          "这个终端不支持隐藏输入密码。请在普通终端中运行 npm run db:setup，或先在当前终端设置 PGPASSWORD 环境变量再运行。",
        ),
      );
      return;
    }

    process.stdout.write(question);
    const input = process.stdin;
    const wasRaw = Boolean(input.isRaw);
    let value = "";

    const cleanup = () => {
      input.removeListener("data", onData);
      input.setRawMode(wasRaw);
      input.pause();
      process.stdout.write("\n");
    };

    const onData = (chunk) => {
      const text = chunk.toString("utf8");

      for (let index = 0; index < text.length; index += 1) {
        const char = text[index];

        if (char === "\u0003") {
          cleanup();
          reject(new SetupError("已取消数据库初始化。"));
          return;
        }

        if (char === "\r" || char === "\n") {
          cleanup();
          resolve(value);
          return;
        }

        if (char === "\u007f" || char === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }

        if (char === "\u001b") {
          // 方向键、Home、End 等会以 ESC [ 开头；直接跳过整个控制序列。
          if (text[index + 1] === "[") {
            index += 2;
            while (index < text.length - 1 && !/[A-Za-z~]/.test(text[index])) {
              index += 1;
            }
          }
          continue;
        }

        if (char >= " ") {
          value += char;
          process.stdout.write("*");
        }
      }
    };

    input.setRawMode(true);
    input.resume();
    input.on("data", onData);
  });
}

async function getAdminPassword() {
  if (process.env.PGPASSWORD) {
    return process.env.PGPASSWORD;
  }

  return askHidden(`请输入 PostgreSQL 管理员（${DEFAULT_ADMIN_USER}）的密码，输入时不会显示：`);
}

function getConnectionParts() {
  const host = process.env.PGHOST ?? "localhost";
  const port = Number(process.env.PGPORT ?? 5432);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new SetupError("PGPORT 必须是 1～65535 之间的整数。");
  }

  return { host, port };
}

function buildDatabaseUrl(host, port, user, password, database) {
  const urlHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${urlHost}:${port}/${encodeURIComponent(database)}`;
}

function saveDatabaseUrl(databaseUrl) {
  const line = `DATABASE_URL=${databaseUrl}`;
  let content = existsSync(envPath) ? readFileSync(envPath, "utf8") : "";

  if (/^DATABASE_URL=.*$/m.test(content)) {
    content = content.replace(/^DATABASE_URL=.*$/m, line);
  } else {
    const separator = content.length === 0 || content.endsWith("\n") ? "" : "\n";
    content = `${content}${separator}${line}\n`;
  }

  writeFileSync(envPath, content, { encoding: "utf8", mode: 0o600 });
}

async function initialSetup() {
  assertIdentifier(APP_USER, "应用账号名");
  assertIdentifier(APP_DATABASE, "数据库名");

  const { host, port } = getConnectionParts();
  const adminPassword = await getAdminPassword();

  if (!adminPassword) {
    throw new SetupError("没有输入密码。请重新运行 npm run db:setup。");
  }

  console.log(`\n正在连接本机 PostgreSQL（${host}:${port}）……`);
  const adminClient = new Client({
    host,
    port,
    user: DEFAULT_ADMIN_USER,
    password: adminPassword,
    database: DEFAULT_ADMIN_DATABASE,
    connectionTimeoutMillis: 5_000,
  });

  let appPassword = "";
  let databaseCreated = false;

  try {
    try {
      await adminClient.connect();
    } catch (error) {
      throw new SetupError(`无法用管理员账号 ${DEFAULT_ADMIN_USER} 登录：${describeError(error)}`);
    }

    const roleName = quoteIdentifier(APP_USER);
    const databaseName = quoteIdentifier(APP_DATABASE);
    appPassword = randomBytes(24).toString("base64url");
    const passwordLiteral = quoteLiteral(appPassword);

    const roleResult = await adminClient.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [
      APP_USER,
    ]);

    if ((roleResult.rowCount ?? 0) > 0) {
      await adminClient.query(`ALTER ROLE ${roleName} WITH LOGIN PASSWORD ${passwordLiteral}`);
      console.log(`应用账号 ${APP_USER} 已存在，已为它设置新的随机密码。`);
    } else {
      await adminClient.query(`CREATE ROLE ${roleName} WITH LOGIN PASSWORD ${passwordLiteral}`);
      console.log(`已创建应用账号：${APP_USER}`);
    }

    const databaseResult = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [APP_DATABASE],
    );

    if ((databaseResult.rowCount ?? 0) > 0) {
      await adminClient.query(`GRANT CONNECT, TEMPORARY ON DATABASE ${databaseName} TO ${roleName}`);
      console.log(`数据库 ${APP_DATABASE} 已存在，保留里面的数据。`);
    } else {
      await adminClient.query(`CREATE DATABASE ${databaseName} OWNER ${roleName}`);
      databaseCreated = true;
      console.log(`已创建数据库：${APP_DATABASE}`);
    }

    if (!databaseCreated) {
      // 对「已经存在、但可能不是本脚本创建」的数据库，补上建表所需的权限。
      const grantClient = new Client({
        host,
        port,
        user: DEFAULT_ADMIN_USER,
        password: adminPassword,
        database: APP_DATABASE,
        connectionTimeoutMillis: 5_000,
      });

      try {
        await grantClient.connect();
        await grantClient.query(`GRANT USAGE, CREATE ON SCHEMA public TO ${roleName}`);
      } finally {
        await grantClient.end().catch(() => {});
      }
    }
  } catch (error) {
    if (error instanceof SetupError) {
      throw error;
    }

    throw new SetupError(`准备数据库账号时失败：${describeError(error)}`);
  } finally {
    await adminClient.end().catch(() => {});
  }

  const databaseUrl = buildDatabaseUrl(host, port, APP_USER, appPassword, APP_DATABASE);
  saveDatabaseUrl(databaseUrl);
  console.log("已把连接信息写入 .env.local（该文件已被 .gitignore 忽略）。");

  await migrateWithUrl(databaseUrl);

  console.log(`\n完成！数据库和 todos 表已经准备好。`);
  console.log(`  数据库：${APP_DATABASE}    应用账号：${APP_USER}`);
  console.log("下一步：在终端运行 npm run dev，然后打开 http://localhost:3000");
}

async function main() {
  if (mode === "--help" || mode === "-h" || mode === "help") {
    showHelp();
    return;
  }

  if (mode !== "setup" && mode !== "migrate") {
    throw new SetupError(`不认识的参数「${mode}」。可用参数：setup、migrate。`);
  }

  loadProjectEnv();
  const existingUrl = process.env.DATABASE_URL;

  if (existingUrl) {
    console.log("发现 DATABASE_URL，正在检查连接并更新表结构……");
    await migrateWithUrl(existingUrl);
    console.log("数据库连接正常，todos 表已就绪。");
    return;
  }

  if (mode === "migrate") {
    throw new SetupError(
      "没有找到 DATABASE_URL。请先在项目根目录运行 npm run db:setup 完成首次初始化。",
    );
  }

  console.log("首次初始化：接下来需要输入安装 PostgreSQL 时设置的管理员密码。");
  await initialSetup();
}

main().catch((error) => {
  console.error(`\n数据库准备没有完成：\n${describeError(error)}`);
  process.exitCode = 1;
});
