import chalk from 'chalk';

export const log = {
  info: (msg) => console.log(chalk.cyan('ℹ'), msg),
  success: (msg) => console.log(chalk.green('✔'), msg),
  warn: (msg) => console.log(chalk.yellow('⚠'), msg),
  error: (msg) => console.log(chalk.red('✖'), msg),
  step: (msg) => console.log(chalk.gray('→'), msg),
  header: (msg) => console.log('\n' + chalk.bold.magenta(msg)),
};
