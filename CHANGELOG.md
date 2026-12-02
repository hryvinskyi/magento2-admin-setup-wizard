# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- Requires `hryvinskyi/magento2-admin-ui` 1.4, whose import map adds the colour picker
  (`@dayflow/blossom-color-picker`) to the kit's shared modules; the README lists it among the specifiers a
  contribution may not declare.

## [1.0.0] - 2026-11-22

### Added
- Wizard definitions declared as data per wizard id, each with its access rule, menu item, configuration section,
  close route and reach (`default`, `website` or `store`).
- Scope ids and the scope tree, narrowed to a wizard's reach.
- Setting descriptors declared per wizard id; the setting kinds `flag`, `choice`, `text`, `number` and `secret`;
  field handlers per wizard and setting.
- Readers of the configuration page's fields, stored values, shipped values and deployment-configuration locks, and
  the state document of a wizard.
- Saving: the `save` and `session` endpoints under each wizard's own access rule, the section writer, and draft items
  (`Api\DraftItemProviderInterface`) that a module saves through endpoints of its own.
- The page every wizard is served from (`hryvinskyi_setup_wizard/wizard/index/id/<wizard id>`): contributions per
  wizard (phrases, step plug-ins, imports, stylesheets, extension data) merged behind the frame's own, and the page
  configuration document. The wizard is an island of the admin UI kit (`hryvinskyi/magento2-admin-ui`): the kit's
  page host prints it and loads its modules, and the frame and the SDK are drawn with the kit's parts and load the
  kit's Preact instead of shipping their own.
- The browser frame and the plug-in SDK (`@hryvinskyi/admin-setup-wizard`) with published type declarations: steps,
  requirements, draft items, review sections, the primary button's label, the saved panel, a header badge, a scope on
  an item's review row, and an item saved last.
- Wording in `en_US` and 25 more locales, machine-translated.
- The step rail draws the line between two steps' markers as two pieces inside each step's own item, from the top
  of the item to its marker and from its marker to the bottom, centred on the 30px marker. The line stays straight
  and unbroken under a hovered step and under the current step's tint, and turns green below a step that is done or
  skipped; the marker sits above it.
- The header names the wizard with the trail of the admin menu that leads to it, above the title: the definition's
  `breadcrumbs`, translated, travel in the page configuration as `wizard.breadcrumbs` (a document without them reads
  as no trail) and are joined with ` › `. A wizard that declares none shows its title alone.
- A close route of three segments may go on with name and value pairs, as a menu item's action does
  (`adminhtml/system_config/edit/section/<section id>`), so Close can lead back to the page the wizard is opened
  from; the scope parameters are added to them.
