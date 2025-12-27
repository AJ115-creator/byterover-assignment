#!/usr/bin/env node

import 'dotenv/config';
import { createCli } from './cli/commands.js';

const program = createCli();
program.parse(process.argv);
