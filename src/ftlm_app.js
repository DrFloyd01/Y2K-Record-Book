/**
 * For the Love of Money (FTLM) Record Book — Application Entry Point
 * Initialized via shared multi-league controller with FTLM configuration.
 */

import { FTLM_CONFIG } from './config/ftlm.js';
import { createLeagueApp } from './core/leagueApp.js';

export const ftlmApp = createLeagueApp(FTLM_CONFIG);
