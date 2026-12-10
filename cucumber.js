// Runs the whole Gherkin spec in features/. Scenarios whose steps aren't written yet show as "undefined",
// and steps for features the app doesn't have yet show as "pending"; only real failures fail the run.
export default {
	import: ['features/support/**/*.mjs', 'features/step_definitions/**/*.mjs'],
	format: ['json:reports/cucumber.json'], // npm run test:spec prints a summary from this
	strict: false
};
