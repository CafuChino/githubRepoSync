import * as path from "jsr:@std/path";
import { simpleGit } from "npm:simple-git";
import cron from "npm:node-cron";
import logger from "./lib/logger.ts";
import { Task } from "./types.ts";

function isDirExists(path: string) {
  try {
    return Deno.statSync(path).isDirectory;
  } catch {
    return false;
  }
}

function isFileExists(path: string) {
  try {
    return Deno.statSync(path).isFile;
  } catch {
    return false;
  }
}

function parseCommandLineArgs() {
  const currentDir = Deno.cwd();
  // -c --config
  let configPath = path.join(currentDir, "config.json");
  const args = Deno.args;
  for (const arg of args) {
    if (arg === "-c" || arg === "--config") {
      // resolve the path
      configPath = path.isAbsolute(args[args.indexOf(arg) + 1]) ? args[args.indexOf(arg) + 1] : path.join(currentDir, args[args.indexOf(arg) + 1]);
    }
  }
  return {
    configPath,
  };
}

function loadConfig(configPath: string) {
  // check if the file exists
  if (!isFileExists(configPath)) {
    logger.error(`Config file ${configPath} is not a file`);
    Deno.exit(1);
  }
  try {
    const config = JSON.parse(Deno.readTextFileSync(configPath));
    return config as { tasks: Task[] };
  } catch (error) {
    logger.error(`Config file ${configPath} is not a valid json file: ${error}`);
    Deno.exit(1);
  }
}


async function syncRepo(task: Task) {
  // check repo root
  const repoRoot = path.join(Deno.cwd(), "repos");
  if (!isDirExists(repoRoot)) {
    logger.info(`Repository root ${repoRoot} not found, creating...`);
    Deno.mkdirSync(repoRoot);
  }
  logger.info(`Syncing ${task.remoteRepository}`);
  const repoPath = path.join(repoRoot, task.remoteRepository.split("/").pop()!.replace(".git", ""));
  if (!isDirExists(repoPath)) {
    logger.info(`Repository ${repoPath} not found, cloning...`);
    await simpleGit().clone(task.remoteRepository, repoPath);
  }
  const repo = simpleGit(repoPath);
  if (!repo.checkIsRepo()) {
    logger.info(`Repository ${repoPath} is not a git repository, cloning...`);
    await repo.clone(task.remoteRepository, repoPath);
  }
  logger.info(`Repository ${repoPath} found, resetting...`);
  // force reset to remote
  await repo.reset(["--hard", "origin/HEAD"]);
  logger.info(`Repository ${repoPath} reset, pulling...`);
  await repo.pull();
  logger.info(`Repository ${repoPath} pulled, checking remote origin...`);
  const remotes = await repo.getRemotes(true);
  if (!remotes.some((remote) => remote.name === "sync-target")) {
    logger.info(`Target repository ${task.targetRepository} not found in remote origin, adding...`);
    await repo.addRemote("sync-target", task.targetRepository);
  }
  // push to target repository
  logger.info(`Pushing to target repository ${task.targetRepository}...`);
  await repo.push("sync-target");
  logger.info(`Pushed to target repository ${task.targetRepository}`);
}

const { configPath } = parseCommandLineArgs();

const config = loadConfig(configPath);

logger.info(`Config loaded: ${configPath}`);

for (const task of config.tasks) {
  cron.schedule(task.cron, () => {
    logger.info(`Running task ${task.remoteRepository}...`);
    syncRepo(task);
    logger.info(`Task ${task.remoteRepository} completed`);
  });
}