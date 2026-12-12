# ShiftBaton privacy policy

Last updated: 12 December 2026

ShiftBaton is a Forge app that runs on Atlassian's infrastructure. It is a hackathon project built for Atlassian Codegeist 2026.

## What the app reads

To rank open work and write a handoff brief, the app reads Jira work items, looks up the Confluence space for the handoff log, and reads Teamwork Graph objects on the site where it is installed, within the permissions shown at installation.

## What the app writes

It writes to Jira work items and creates Confluence pages on the same site, when a user asks it to.

## What the app stores

App settings are kept in Forge storage for your site. The settings structure includes a list of on-call contacts (line, name, phone), which is empty by default; this version has no screen for entering it.

## What leaves Atlassian

Nothing. The app sends no data to external services, and the developer has no server that receives your data. There is no analytics or advertising.

## Removing data

Uninstalling the app removes it from your site; Atlassian handles deletion of Forge app storage. Pages and work items the app created stay in your site until you delete them.

## Contact

Open an issue at https://github.com/poong016-wq/shiftbaton/issues
