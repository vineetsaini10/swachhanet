# Runs the same checks as `npm run smoke` in backend/. Needs the stack running and seeded.
node "$PSScriptRoot\..\backend\scripts\smoke.js"
exit $LASTEXITCODE
