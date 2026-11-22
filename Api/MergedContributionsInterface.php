<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;

/**
 * Everything one wizard's page is given by contributions, put together: this module's frame first, then the
 * contributions registered for that wizard, in registration order
 *
 * Contributions add to one another and never replace one another. A phrase key, a plug-in id, an import specifier or a
 * plug-in's extension data given twice with different values is a fault of that wizard's declaration, never a silent
 * win for the later module; the same value given twice is merged into one. A stylesheet given twice is linked once,
 * where it was first given. Only the wizard asked for is put together, so a fault in one wizard's contributions never
 * reaches another wizard's page.
 *
 * @phpstan-import-type JsonData from WizardContributionInterface
 * @phpstan-type Plugin array{id: string, module: string}
 * @phpstan-type Merged array{
 *     phrases: array<string, string>,
 *     plugins: list<Plugin>,
 *     imports: array<string, string>,
 *     styles: list<string>,
 *     extensions: array<string, JsonData>
 * }
 * @api
 */
interface MergedContributionsInterface
{
    /**
     * Put together what a wizard's page is given
     *
     * @param string $wizardId
     * @return Merged Phrases translated into the locale active when this is called; plug-ins in the order given; every
     *     plug-in's specifier among the imports
     * @throws InvalidDeclarationException When a contribution to the wizard is registered wrongly, gives something
     *     that cannot be used, or clashes with another; the message names the wizard, the kind and the key
     * @phpstan-impure The phrases follow the locale active when it is called
     */
    public function forWizard(string $wizardId): array;
}
