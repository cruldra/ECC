'use strict';

const crypto = require('crypto');
const fs = require('fs');
const https = require('https');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');
const { writeFileAtomic } = require('../atomic-write');

// Bumping the version means updating the checksums, PROTOCOL_VERSION in server-client.js and DISABLED_TOOLS, then running tests/integration/openidea.test.js.
const SERVER_VERSION = '0.1.64';
const RELEASES = 'https://github.com/l0ng-ai/openidea/releases/download';
const CHECKSUMS = {
  'linux-aarch64': 'b51c841ef77c0dc78fa50a64eb803273b2539e8bdb0dd44fd59de6e087c44189',
  'linux-x86_64': '89f368404854c225412200f6acdcdaafa63a379934c5dd1158b3d86f30d5873f',
  'macos-aarch64': '4a1f6bf86ff6d2ce34b9a64b53a5539769c2d735002d494edc6c36a6bd88bf83',
  'macos-x86_64': '87fe0702ad33f0735eadeb6b18e59bf5fad8cce0a3d299ca3e1579d173067e61',
  'windows-aarch64': '34fe16cd3c5d4d323b85e54948cef686ff1ae8cf145713191129bc45fe25a166',
  'windows-x86_64': 'e6f8a36a5a98befda6bf33aa01afb1093f85c3b59b26fa23e7bee8a14ee98d14'
};
const SYSTEMS = { darwin: 'macos', linux: 'linux', win32: 'windows' };
const ARCHITECTURES = { arm64: 'aarch64', x64: 'x86_64' };
const MAX_REDIRECTS = 5;
const IDLE_SECONDS = 1800;

// The tools of the built-in MCP server the bridge never calls. Some run commands or reach databases, and that server has no window to ask for permission in.
const DISABLED_TOOLS = [
  'apply_patch',
  'build_project',
  'control_automation',
  'create_new_file',
  'execute_run_configuration',
  'execute_sql_query',
  'get_all_open_file_paths',
  'get_current_file',
  'get_database_object_description',
  'get_file_problems',
  'get_project_problems',
  'get_repositories',
  'get_run_configurations',
  'get_run_status',
  'get_workspace_roots',
  'git_diff',
  'git_status',
  'http_list_requests',
  'http_run_request',
  'list_automations',
  'list_database_connections',
  'list_database_schemas',
  'list_directory_tree',
  'list_plugin_views',
  'list_runs',
  'list_schema_objects',
  'open_file_in_editor',
  'optimize_imports',
  'preview_automation_schedule',
  'read_file',
  'read_run_output',
  'reformat_file',
  'rename_refactoring',
  'reveal_plugin_view',
  'run_command',
  'save_automation',
  'search_file',
  'search_regex',
  'search_symbol',
  'search_text',
  'send_run_input',
  'set_git_log_filter',
  'stop_run',
  'wait_for_run',
  'xdebug_control_session',
  'xdebug_evaluate_expression',
  'xdebug_get_console_output',
  'xdebug_get_debugger_status',
  'xdebug_get_frame_values',
  'xdebug_get_stack',
  'xdebug_get_threads',
  'xdebug_get_value_by_path',
  'xdebug_list_breakpoints',
  'xdebug_remove_breakpoint',
  'xdebug_run_to_line',
  'xdebug_set_breakpoint',
  'xdebug_set_variable',
  'xdebug_start_debugger_session'
];

/** The folder everything the bridge installs or caches goes into, shared by every agent on the machine. */
function openideaHome(env = process.env) {
  return env.ECC_OPENIDEA_HOME ? path.resolve(env.ECC_OPENIDEA_HOME) : path.join(env.HOME || os.homedir(), '.ecc', 'openidea');
}

function platformName(platform = process.platform, arch = process.arch) {
  const name = `${SYSTEMS[platform]}-${ARCHITECTURES[arch]}`;
  if (!CHECKSUMS[name]) throw new Error(`OpenIDEA has no server for ${platform} ${arch}`);
  return name;
}

function download(url, target, redirects = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    https
      .get(url, response => {
        const { statusCode, headers } = response;
        if (statusCode >= 300 && statusCode < 400 && headers.location && redirects > 0) {
          response.resume();
          download(new URL(headers.location, url), target, redirects - 1).then(resolve, reject);
        } else if (statusCode !== 200) {
          response.resume();
          reject(new Error(`downloading ${url} answered ${statusCode}`));
        } else {
          pipeline(response, fs.createWriteStream(target)).then(resolve, reject);
        }
      })
      .on('error', reject);
  });
}

async function sha256(file) {
  const hash = crypto.createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

// What an earlier ECC installed. A session still running it downloads its server again if it has to start it once more.
function dropOtherVersions(home) {
  for (const folder of [path.join(home, 'server'), path.join(home, 'projects')]) {
    for (const version of fs.existsSync(folder) ? fs.readdirSync(folder) : []) {
      if (version !== SERVER_VERSION) fs.rmSync(path.join(folder, version), { recursive: true, force: true, maxRetries: 2 });
    }
  }
}

// Downloads under way in this process, by the program they install: the first question often comes while the download a session starts with is still running.
const downloads = new Map();

/**
 * Returns the path of the pinned [openidea-server](https://openidea.sh/en/guide/remote/server), downloading and checking it the first time.
 *
 * @param fetchFile downloads a URL to a file; replaced in tests
 * @throws Error when the download fails or its checksum is wrong
 */
async function ensureServer(home, { env = process.env, platform = platformName(), checksum = CHECKSUMS[platform], fetchFile = download } = {}) {
  if (env.ECC_OPENIDEA_SERVER) return path.resolve(env.ECC_OPENIDEA_SERVER);
  const directory = path.join(home, 'server', SERVER_VERSION);
  const binary = path.join(directory, platform.startsWith('windows') ? 'openidea-server.exe' : 'openidea-server');
  if (fs.existsSync(binary)) return binary;
  if (!downloads.has(binary)) {
    const pending = installServer(home, binary, `${RELEASES}/v${SERVER_VERSION}/openidea-server-${platform}.gz`, checksum, fetchFile);
    downloads.set(
      binary,
      pending.finally(() => downloads.delete(binary))
    );
  }
  return downloads.get(binary);
}

async function installServer(home, binary, url, checksum, fetchFile) {
  const directory = path.dirname(binary);
  fs.mkdirSync(directory, { recursive: true });
  // Sessions that start together may each download it; whichever finishes last replaces an identical file.
  const temporary = path.join(directory, `.${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  try {
    await fetchFile(url, `${temporary}.gz`);
    const actual = await sha256(`${temporary}.gz`);
    if (actual !== checksum) throw new Error(`the downloaded openidea-server has checksum ${actual}, expected ${checksum}`);
    await pipeline(fs.createReadStream(`${temporary}.gz`), zlib.createGunzip(), fs.createWriteStream(temporary, { mode: 0o755 }));
    fs.renameSync(temporary, binary);
    dropOtherVersions(home);
  } finally {
    fs.rmSync(`${temporary}.gz`, { force: true });
    fs.rmSync(temporary, { force: true });
  }
  return binary;
}

// JSON strings, numbers, booleans and arrays of them are valid TOML.
function toToml(settings, prefix = []) {
  const lines = [];
  const tables = [];
  for (const [key, value] of Object.entries(settings)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) tables.push(toToml(value, [...prefix, key]));
    else lines.push(`${key} = ${JSON.stringify(value)}\n`);
  }
  return (lines.length ? `[${prefix.join('.')}]\n${lines.join('')}\n` : '') + tables.join('');
}

/**
 * Prepares the server's own folder for one project: its settings, and the language servers it shares with the other projects.
 *
 * Every project has a server of its own, because the settings that tell a language server where the project's code and interpreter are apply to a whole server.
 *
 * @param settings settings added to the ones every project gets
 * @return the folder to pass as `OPENIDEA_SERVER_HOME`
 */
function prepareProjectHome(home, root, settings = {}) {
  const id = `${path.basename(root).replace(/[^\w.-]/g, '_') || 'root'}-${crypto.createHash('sha256').update(root).digest('hex').slice(0, 12)}`;
  // A server of one release refuses a client of another, so sessions of different ECC versions get different servers.
  const directory = path.join(home, 'projects', SERVER_VERSION, id);
  const tools = path.join(home, 'tools');
  fs.mkdirSync(path.join(directory, 'config'), { recursive: true });
  fs.mkdirSync(path.join(directory, 'data'), { recursive: true });
  fs.mkdirSync(tools, { recursive: true });
  try {
    fs.symlinkSync(tools, path.join(directory, 'data', 'tools'), 'junction');
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  fs.writeFileSync(path.join(directory, 'root'), root);
  const text = toToml({ mcpServer: { enabled: true, fixedPort: false, disabledTools: DISABLED_TOOLS }, ...settings });
  const file = path.join(directory, 'config', 'settings.toml');
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== text) writeFileAtomic(file, text);
  return directory;
}

/** Removes the folders of projects that no longer exist, such as the worktrees of merged branches. */
function pruneProjectHomes(home) {
  const list = folder => (fs.existsSync(folder) ? fs.readdirSync(folder).map(name => path.join(folder, name)) : []);
  for (const directory of list(path.join(home, 'projects')).flatMap(list)) {
    const marker = path.join(directory, 'root');
    if (fs.existsSync(marker) && !fs.existsSync(fs.readFileSync(marker, 'utf8'))) fs.rmSync(directory, { recursive: true, force: true });
  }
}

/** The environment a server runs in: it keeps its files in `projectHome`, and stops itself half an hour after losing a session that ended without closing its project. */
function serverEnvironment(projectHome, env = process.env) {
  return { ...env, OPENIDEA_SERVER_HOME: projectHome, OPENIDEA_SERVER_IDLE_TIMEOUT_SECONDS: String(IDLE_SECONDS) };
}

module.exports = { CHECKSUMS, DISABLED_TOOLS, SERVER_VERSION, ensureServer, openideaHome, platformName, prepareProjectHome, pruneProjectHomes, serverEnvironment, toToml };
