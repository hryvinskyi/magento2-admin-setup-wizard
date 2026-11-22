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
 * What a module adds to one wizard's page besides its settings: the wording its browser code asks for, the step
 * plug-ins the frame loads, the modules those plug-ins import by bare specifier, the stylesheets they are drawn with
 * and the data only its own plug-in reads
 *
 * A module registers a contribution as an item of the `contributions` argument of this module's
 * `Hryvinskyi\AdminSetupWizard\Model\Page\Contributions` in its own global `etc/di.xml`, grouped under the wizard id,
 * then named as the module likes. `Hryvinskyi\AdminSetupWizard\Model\Page\Contribution` takes all five parts as
 * `di.xml` data, so a module can contribute without writing a class.
 *
 * The contribution object is built with every other contribution of every wizard, so its constructor must not fail:
 * what it gives is checked when its wizard's page is assembled, and a fault fails that wizard alone.
 *
 * @phpstan-type JsonData array<mixed>|\stdClass|string|int|float|bool|null
 * @api
 */
interface WizardContributionInterface
{
    /**
     * What a plug-in id is made of: a lower-case letter, then up to 31 lower-case letters, digits and underscores
     */
    public const PLUGIN_ID_PATTERN = '/^[a-z][a-z0-9_]{0,31}$/D';

    /**
     * What a phrase key is made of: dot-separated words of letters, digits, underscores and hyphens, the first word
     * starting with a letter
     */
    public const PHRASE_KEY_PATTERN = '/^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*$/D';

    /**
     * What a stylesheet's file id is: `Vendor_Module::path/file.css`, without a `..` segment
     */
    public const STYLE_FILE_ID_PATTERN = '#^[A-Za-z0-9]+_[A-Za-z0-9]+::(?!.*\.\.)[A-Za-z0-9_/.-]+\.css$#D';

    /**
     * Get the wording the browser code asks for, translated into the locale of the request reading it
     *
     * Translate on every read, never once when the contribution is built: a contribution is shared, so a text
     * translated once would keep the first request's language. A count-dependent text has one key per plural category
     * (`<key>.one`, `<key>.other`); placeholders are `%1` to `%n`.
     *
     * @return array<string, string> Text keyed by phrase key (PHRASE_KEY_PATTERN)
     * @throws InvalidDeclarationException When the contribution's own declaration cannot be used
     * @phpstan-impure The answer follows the locale active when it is read
     */
    public function getPhrases(): array;

    /**
     * Get the step plug-ins the frame loads
     *
     * @return array<string, string> The bare module specifier the frame imports each plug-in by, keyed by plug-in id
     *     (PLUGIN_ID_PATTERN); the specifier is one some contribution to the same wizard imports
     * @throws InvalidDeclarationException When the contribution's own declaration cannot be used
     */
    public function getPlugins(): array;

    /**
     * Get the modules the browser imports by bare specifier
     *
     * @return array<string, string> The file id of each built module (`Vendor_Module::path/file.js`, or `.mjs`),
     *     keyed by the bare specifier it is imported by
     * @throws InvalidDeclarationException When the contribution's own declaration cannot be used
     */
    public function getImports(): array;

    /**
     * Get the stylesheets the contribution's plug-ins are drawn with, linked after the frame's own
     *
     * @return list<string> File ids (STYLE_FILE_ID_PATTERN), in the order they are linked
     * @throws InvalidDeclarationException When the contribution's own declaration cannot be used
     */
    public function getStyles(): array;

    /**
     * Get the data only a plug-in reads
     *
     * Opaque to the frame and printed into the page as it is, so it is plain JSON data and never a secret. Anything
     * that differs between scopes is keyed inside by scope id (`default`, `website:<id>`, `store:<id>`) for every scope
     * it applies to, since a person switches scope without reloading the page.
     *
     * @return array<string, JsonData> Keyed by plug-in id
     * @throws InvalidDeclarationException When the contribution's own declaration cannot be used
     */
    public function getExtensionData(): array;
}
