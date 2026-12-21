/**
 * The texts users see at runtime, in one place so they can be translated later.
 * The texts of package.json are in package.nls.json.
 */
export const messages = {
  outputChannelName: 'GoEasyERP',
  showOutput: 'Show Output',

  dockerMissing: 'Docker is required and is not installed.',
  dockerUnreachable:
    'Docker is installed but cannot be reached. Start Docker, and check that your user may use it.',
  dockerNoCompose: 'Docker Compose is required and is not installed.',
  installDocker: 'Install Docker',
  oldDocker: (version: string) =>
    `Docker Engine ${version} is older than 28. With it, other computers on your network can reach the container's debugger. Update Docker, or put GOEASYERP_DEBUG=false in the container's .env file.`,

  busy: 'Another container operation is running. Wait until it has finished.',
  failed: (reason: string) => `GoEasyERP: ${reason}`,

  loadingVersions: 'Looking up the base versions',
  versionsUnavailable: (reason: string) =>
    `The list of base versions is not available (${reason}). Enter the version.`,
  noVersions: 'No base release with the development endpoint was found.',
  pickVersion: 'Base version of the new container',
  newest: 'newest',
  enterVersion: (minimum: string) => `Base version, ${minimum} or newer`,
  badVersion: (minimum: string) => `Enter a version such as ${minimum}, ${minimum} or newer.`,
  enterPort: 'Port of the new container on this computer',
  badPort: 'Enter a port from 1024 to 65535.',
  portBusy: (port: number) => `Port ${port} is in use. Choose another.`,
  enterPassword: (user: string) => `Password for the user ${user} of the new container`,
  repeatPassword: 'Repeat the password',
  passwordsDiffer: 'The passwords are not the same.',
  passwordTooShort: (length: number) => `The password needs at least ${length} characters.`,
  passwordHasUserId: (user: string) => `The password must not contain the user ID ${user}.`,
  userExists: (project: string) =>
    `${project} has a user already. The password you entered was not used.`,
  passwordRefused: (reason: string) => `The server refused the password: ${reason}`,

  creating: (project: string) => `Creating ${project}`,
  starting: (project: string) => `Starting ${project}`,
  stopping: (project: string) => `Stopping ${project}`,
  removing: (project: string) => `Removing ${project}`,
  downloadingFiles: 'Downloading the compose files',
  startingContainer: 'Starting (a first start takes a few minutes)',
  creatingUser: 'Making the first user',

  created: (project: string, server: string, user: string) =>
    `${project} is running at ${server}. Log in as ${user}.`,
  started: (project: string, server: string) => `${project} is running at ${server}.`,
  stopped: (project: string) => `${project} is stopped.`,
  removed: (project: string) => `${project} is removed.`,
  incomplete: (project: string) =>
    `${project} is not ready. Run "Start Local Container" to try again, or "Remove Local Container".`,
  cancelled: (project: string) => `Cancelled. ${project} is not ready.`,

  noContainers: 'There is no local container yet. Run "Create Local Container".',
  pickContainer: (action: string) => `Local container to ${action}`,
  actionStart: 'start',
  actionStop: 'stop',
  actionRemove: 'remove',
  actionUpgrade: 'upgrade',
  pickUpgradeVersion: (current: string) => `Version to upgrade to (now ${current})`,
  alreadyNewest: (project: string, version: string) =>
    `${project} runs ${version}, the newest release.`,
  confirmUpgrade: (project: string, from: string, to: string) =>
    `Upgrade ${project} from ${from} to ${to}?`,
  confirmUpgradeDetail:
    "The database is upgraded with it and cannot be moved back to the older version. Apps you published are built again, which takes a few minutes. Your app's files are not touched.",
  badUpgradeVersion: (current: string) => `Enter a version newer than ${current}.`,
  upgrade: 'Upgrade',
  upgrading: (project: string, version: string) => `Upgrading ${project} to ${version}`,
  upgraded: (project: string, version: string) =>
    `${project} runs ${version} now. Download Base fetches the base source for it.`,
  containerDetail: (version: string, server: string) => `base ${version}, ${server}`,

  tableDetail: (id: number) => `Table ${id}`,
  pageDetail: (id: number) => `Page ${id}`,
  writesNumber: (detail: string) =>
    `${detail} · writes the number: names need GoEasyERP 0.1.219 (Upgrade Local Container)`,
  ownTable: 'A table of your app',
  tableLogic: (table: string) => `GoEasyERP: Triggers of the table ${table}`,
  tableHover: (name: string, id: number) => `**${name}**: table ${id} of the base application`,
  pageHover: (name: string, id: number) => `**${name}**: page ${id} of the base application`,
  state: { running: 'running', stopped: 'stopped', absent: 'not running' },

  required: 'Enter a value.',
  appName: 'Name of the new app',
  appPublisher: "The app's publisher",
  appContact: 'A web address or e-mail address to reach the publisher',
  appPrefix: "Prefix of the app's own names",
  badPrefix: '2 to 10 lower case letters and digits, starting with a letter.',
  appParent: (folder: string) => `Folder to create "${folder}" in`,
  appParentButton: 'Create Here',
  folderNotEmpty: (folder: string) => `The folder ${folder} is not empty.`,
  appCreated: (folder: string, from: number, to: number) =>
    `The app is in ${folder}, with the numbers ${from} to ${to}.`,
  openFolder: 'Open',
  openNewWindow: 'Open in New Window',

  noApp: 'No GoEasyERP app is open: no application.yaml that depends on the base application.',
  offerDownload: 'Download the base for code completion in this GoEasyERP app?',
  downloadBase: 'Download Base',
  preparingBase: (version: string) => `Base ${version}`,
  baseReady: (version: string) => `The base ${version} with the app is ready.`,
  step: {
    source: 'Downloading the base',
    go: 'Preparing Go',
    copy: 'Copying the base',
    merge: 'Merging the app',
    generate: 'Generating the table code',
  },
  serverOlder: (required: string, server: string, version: string) =>
    `The app requires base ${required}, but ${server} runs ${version}. Change "server" in launch.json, or run Upgrade Local Container.`,
  openLaunchJson: 'Open launch.json',
  skippedFile: {
    notExtension:
      'The base does not read this file, so nothing in it is added. A file in tables, pages or menus must end in ".extend.yaml".',
    notObject:
      'The base does not read this file. A file in custom/tables, custom/pages or custom/reports must end in ".yaml", not ".yml" or ".extend.yaml".',
    subfolder:
      'The base does not read this file. Put it directly in custom/tables, custom/pages or custom/reports, not in a subfolder.',
    unnumbered:
      'The build refuses this file from GoEasyERP 0.1.236 on: the file of a new table, page or report layout starts with its number, as in 50000-loyalty-tier.yaml.',
  },
  pickBaseVersion: 'Base version the app is built against',
  serverUnreachable: (server: string) => `${server} does not answer.`,
  serverTooOld: (server: string, version: string, minimum: string) =>
    `${server} runs ${version}; ${minimum} or newer is needed.`,
  appErrors: 'The app could not be merged into the base. See the Problems panel.',
  terminalPath: (version: string) =>
    `Adds Go ${version}, which the base is built with, to the PATH.`,

  translationsNeedBase: 'Run GoEasyERP: Download Base first.',
  translationsAdded: (count: number) =>
    `Added ${count} texts to translations/. Those marked "# translate" are still to be translated.`,
  translationsUpToDate: 'The translation files have every text of the app.',
  translationsIncomplete: (count: number) =>
    `Added ${count} texts, but not everything could be checked. See the output.`,
  translationsSkipped: (file: string) => `${file} is not valid YAML: nothing was taken from it.`,
  translationsUnchecked: (reason: string) =>
    `The base could not check the texts, so those of reports, routines and messages may be missing: ${reason}`,
  checkingTexts: 'Checking the texts',
  textsMissing: (file: string, keys: string[]) =>
    `Missing in ${file}: ${keys.slice(0, 5).join(', ')}${keys.length > 5 ? ` and ${keys.length - 5} more` : ''}. Run GoEasyERP: Update Translations.`,
  textsUnchecked: (reason: string) => `The texts were not checked: ${reason}`,
  translationsUnused: (keys: string) => `Texts that no definition uses: ${keys}`,

  compileTask: 'Compile',
  auditing: 'App audit',
  typeChecking: "App audit: the base's names the code uses",
  refused: 'REFUSED',
  approved: 'approved',
  packaged: (path: string) => `Package: ${path}`,
  compiled: 'The app compiled. Nothing was published.',
  compileFailed: 'The app has errors. See the Problems panel.',
  packageWritten: (path: string) => `The package is in ${path}.`,
  reveal: 'Show in File Manager',

  badSetting: (name: string) => `The launch configuration's "${name}" cannot be used.`,
  noRecreate:
    'schemaUpdateMode "recreate" is not available yet. Use "synchronize", which adds new tables and fields.',
  connecting: (server: string) => `Connecting to ${server}`,
  loginPassword: (user: string, server: string) => `Password of ${user} on ${server}`,
  plainHttp: (server: string) => `Send your password to ${server} without encryption?`,
  plainHttpDetail:
    'The address starts with http and is not this computer, so others on the network can read the password. Use an https address if the server has one.',
  sendPassword: 'Send Password',
  passwordNotSent: 'The password was not sent.',
  attaching: 'Attaching the debugger',
  debuggerOff: (server: string) =>
    `${server} does not run the build under a debugger, so breakpoints do nothing. Debugging needs a GoEasyERP version with it, and GOEASYERP_DEBUG not set to false.`,
  debugOtherComputer: (server: string) =>
    `No debugger: ${server} is another computer, and its debugger is reachable only from there.`,
  debugNoSource: (version: string) =>
    `No debugger: the app's go.mod or the source of base ${version} is missing. Run Download Base.`,
  debugFailed: (port: number) => `The debugger could not attach on port ${port}.`,
  noBreakOnError: (version: string) =>
    `"breakOnError" needs a base newer than 0.1.227, and the server runs ${version}. Run Upgrade Local Container.`,
  stoppedOnError: (error: string) => `Stopped on an error: ${error}`,
  errorStops: 'The debugger stops on every error, also one the code handles itself. F5 continues.',
  debugStops:
    'While the debugger is stopped at a breakpoint, the whole server waits, the browser too. A debug build also runs slower.',
  restartOffer: (server: string) =>
    `${server} does not answer. If a debugger left it stopped at a breakpoint, restart it.`,
  restartServer: 'Restart Server',
  actionRestart: 'restart',
  actionLoad: 'load the copy into',
  pickDump: 'The dump of the production database (pg_dump -Fc)',
  loadDump: 'Load',
  dumpInWorkspace:
    'The dump is in your workspace, where it could end up in a commit. It holds real data: move it out first.',
  confirmCopy: (file: string) =>
    `This replaces the database of the development container with ${file}. The copy holds real data.`,
  confirmCopyDetail: (project: string) =>
    `Everything in the database of ${project} is deleted. Never copy production's prod.env or its keys to this computer.`,
  replaceDatabase: 'Replace Database',
  loadingCopy: (project: string) => `Loading a production copy into ${project}`,
  restoring: 'Restoring the database; a large one takes a while',
  securing: 'Making the copy safe to use',
  copyVersion: (copy: string, container: string, newer: boolean) =>
    `The copy comes from base version ${copy}, and the container runs ${container}. For the same code as production, ${newer ? `run Upgrade Local Container to ${copy}` : `create a local container of ${copy}`} and load the dump again. Loading anyway means other code and line numbers.`,
  loadAnyway: 'Load Anyway',
  copyNotReady: (project: string) =>
    `The server of ${project} is not started: its database holds the production copy as loaded. Run Load Production Copy again, or remove the container.`,
  copyLoaded: (superUsers: number | undefined) =>
    `The production copy is loaded. Log in with a production user that has SUPER, with its production password${superUsers === 0 ? ' (the copy has none who can log in)' : ''}, and set that user in launch.json. Other users are deactivated, jobs are On Hold, and e-mail, AI agents and API tokens are off. It holds real data: remove the container and the dump when you are done.`,
  restarting: (project: string) => `Restarting the server of ${project}`,
  restarted: (project: string) => `The server of ${project} is running again.`,
  compiling: 'Compiling',
  uploading: 'Publishing',
  building: (step: string) => `Building… ${step}`,
  buildingLong: (step: string) => `Building on the server, which takes a few minutes: ${step}`,
  took: (time: string) => `Time taken: ${time}`,
  switching: 'Waiting for the server to run the build',
  buildFailed: (no: number, status: string, reason: string) =>
    `Build ${no} ${status.toLowerCase()}${reason ? `: ${reason}` : '.'}`,
  notLive: 'The build succeeded, but the server did not start to run it.',
  notDevelopmentServer:
    'This is not a development server: it takes no apps from VS Code. Use a local container, or install the app as a package.',
  published: (no: number, server: string) => `Build ${no} is live on ${server}.`,
  publishStopped: 'Stopped waiting. A build the server has started still runs.',
  publishBusy: 'A publish is running. Wait until it has finished.',
  unpublish: 'Unpublish',
  confirmUnpublish: (app: string, server: string) => `Unpublish ${app} from ${server}?`,
  unpublished: (app: string, no: number) => `${app} is unpublished (build ${no}).`,
  noAppId: 'application.yaml has no id.',
  pickConfiguration: 'Server to unpublish from',
  openBrowser: 'Open in Browser',

  offline: 'offline',
  runningBuild: (build: number) => `running build ${build}`,
  statusTooltip: 'GoEasyERP: show the output',
  pickToOpen: 'Server to open in the browser',
  noEditor: 'Open a file and place the cursor where the number belongs.',
  seriesFull: "The app's number series has no free number left.",
  pickObjectType: 'Type of the new object',
  objectType: { table: 'Table', page: 'Page', report: 'Report', codeunit: 'Routine' },

  confirmRemove: (project: string) => `Remove the container ${project}?`,
  confirmRemoveDetail: 'This deletes its database. It cannot be undone.',
  remove: 'Remove',
} as const;
