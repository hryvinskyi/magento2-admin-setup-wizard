<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;

/**
 * What the browser is given to work with for one wizard: the scopes it offers, every setting it edits, each with its
 * shipped value and the values stored scope by scope, and the slices of the draft items step plug-ins added
 *
 * The browser works out which value applies at a scope from these facts: the scope's own value, else the nearest
 * ancestor's (store view, then website, then default), else the shipped one.
 *
 * - The wizard's reach narrows the scope tree first: a `default`-reach wizard offers the default scope alone, whatever
 *   its settings' fields allow. A setting's reach is the narrower of its field's and the wizard's.
 * - Only scopes of the tree within the setting's reach appear under `values` and `locks`, so a row left behind by a
 *   deleted website or store view, or a store-view row of a setting that cannot be set per store view, is never
 *   reported.
 * - A scope fixed by the deployment configuration reports the value the store reads there, under `values`, and why
 *   it cannot be changed, under `locks`; a setting stored under several paths is locked where any of them is.
 * - A secret is reported only as whether it is set: each kind decides what of a stored value the browser sees.
 * - A setting stored under a path whose configuration section the signed-in user may not open is not reported at all.
 * - A scope the configuration page would not let a person change the setting at — the deployment configuration fixes
 *   it there, or the page hides or disables the field — is reported under `locks` with the reason.
 * - `items` holds the slice of each draft item a step plug-in registered for the wizard, keyed by item id: only items
 *   whose access rule the user's role allows; an item whose provider fails to give a slice JSON can carry is logged
 *   and left out, and the wizard still opens. An empty slice is an empty object.
 * - Every map that may be empty (`values`, `locks`, `items`) is an empty object when it is empty, so the state encodes
 *   to JSON objects throughout.
 * - `pattern`, `min`, `max` and `caseInsensitive` appear only on a setting that has them.
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 * @phpstan-import-type Option from SettingPresentationInterface
 * @phpstan-import-type WireValue from SettingKindInterface
 * @phpstan-type Setting array{
 *     key: string,
 *     path: string,
 *     kind: string,
 *     step: string,
 *     label: string,
 *     options: list<Option>,
 *     reach: 'default'|'website'|'store',
 *     builtIn: WireValue,
 *     values: array<string, WireValue>|\stdClass,
 *     locks: array<string, string>|\stdClass,
 *     pattern?: array{source: string, flags: string},
 *     min?: int,
 *     max?: int,
 *     caseInsensitive?: true
 * }
 * @phpstan-type Items array<string, array<string, mixed>|\stdClass>|\stdClass
 * @phpstan-type State array{scopes: list<Scope>, settings: list<Setting>, items: Items}
 * @api
 */
interface WizardStateInterface
{
    /**
     * Read the current state of a wizard for the signed-in admin user
     *
     * @param string $wizardId
     * @return State
     * @throws UnknownWizardException When no wizard is declared under the id
     * @throws InvalidDeclarationException When the wizard, one of its settings or one of its draft items cannot be
     *     used: no field on the configuration page, an unknown kind, a pattern the browser cannot use, an item
     *     registered wrongly
     */
    public function forWizard(string $wizardId): array;
}
