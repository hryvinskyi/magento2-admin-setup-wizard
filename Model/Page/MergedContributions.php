<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\MergedContributionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;
use Hryvinskyi\AdminUi\Api\Page\ImportMapBuilderInterface;
use Hryvinskyi\AdminUi\Api\Page\IslandPageInterface;

/**
 * Puts a wizard's contributions together behind the frame's own, checking every entry each one gives
 *
 * Each entry is checked as it is read: a phrase key, a plug-in id and an extension-data id of the right form, a bare
 * specifier for each plug-in and import, a module's file id for each import and a stylesheet's for each style, and
 * extension data that is plain JSON data all the way down (arrays, empty-map objects, text, finite numbers, booleans
 * and null). Every plug-in must be importable: its specifier is among the imports some contribution to the same wizard
 * gives. No import may name a specifier of the admin UI kit's (the kit and the UI library): the page host resolves
 * those itself, for every island. A fault names the wizard, the contribution, the kind and the key.
 *
 * @phpstan-import-type JsonData from WizardContributionInterface
 */
class MergedContributions implements MergedContributionsInterface
{
    /**
     * What the keys of each kind of text entry look like
     */
    private const KEY_PATTERNS = [
        'phrase' => WizardContributionInterface::PHRASE_KEY_PATTERN,
        'plug-in' => WizardContributionInterface::PLUGIN_ID_PATTERN,
        'import' => ImportMapBuilderInterface::SPECIFIER_PATTERN,
    ];

    /**
     * What the values of each kind of text entry look like: any text for a phrase
     */
    private const VALUE_PATTERNS = [
        'phrase' => '/^.*$/sD',
        'plug-in' => ImportMapBuilderInterface::SPECIFIER_PATTERN,
        'import' => ImportMapBuilderInterface::FILE_ID_PATTERN,
    ];

    /**
     * How deep extension data may nest, as deep as JSON encoding goes by default
     */
    private const MAX_DEPTH = 512;

    /**
     * @param ContributionsInterface $contributions
     * @param WizardContributionInterface $frame The frame's own part of every wizard's page
     */
    public function __construct(
        private readonly ContributionsInterface $contributions,
        private readonly WizardContributionInterface $frame
    ) {
    }

    /**
     * @inheritDoc
     *
     * @phpstan-impure The phrases follow the locale active when it is called
     */
    public function forWizard(string $wizardId): array
    {
        $texts = ['phrase' => [], 'plug-in' => [], 'import' => []];
        $styles = [];
        $extensions = [];
        $encodedData = [];
        $givenBy = [];
        $dataGivenBy = [];
        foreach ($this->sources($wizardId) as $source => $contribution) {
            [$parts, $contributedStyles, $contributedData] = $this->read($wizardId, $source, $contribution);
            foreach ($parts as $kind => $entries) {
                foreach ($entries as $key => $value) {
                    $key = $this->checked($wizardId, $source, $kind, $key, self::KEY_PATTERNS[$kind], 'key');
                    $value = $this->checked($wizardId, $source, $kind, $value, self::VALUE_PATTERNS[$kind], 'value');
                    if (array_key_exists($key, $texts[$kind]) && $texts[$kind][$key] !== $value) {
                        $this->clash($wizardId, $kind, $key, $givenBy[$kind][$key] ?? '', $source);
                    }
                    $texts[$kind][$key] = $value;
                    $givenBy[$kind][$key] ??= $source;
                }
            }
            foreach ($contributedStyles as $fileId) {
                $fileId = $this->checked(
                    $wizardId,
                    $source,
                    'stylesheet',
                    $fileId,
                    WizardContributionInterface::STYLE_FILE_ID_PATTERN,
                    'file id'
                );
                if (!in_array($fileId, $styles, true)) {
                    $styles[] = $fileId;
                }
            }
            foreach ($contributedData as $pluginId => $data) {
                $pluginId = $this->checked(
                    $wizardId,
                    $source,
                    'extension data',
                    $pluginId,
                    WizardContributionInterface::PLUGIN_ID_PATTERN,
                    'key'
                );
                $encoded = $this->encodedJsonData($wizardId, $source, $pluginId, $data);
                if (array_key_exists($pluginId, $encodedData) && $encodedData[$pluginId] !== $encoded) {
                    $this->clash($wizardId, 'extension data', $pluginId, $dataGivenBy[$pluginId] ?? '', $source);
                }
                $extensions[$pluginId] = $data;
                $encodedData[$pluginId] = $encoded;
                $dataGivenBy[$pluginId] ??= $source;
            }
        }
        $this->checkNoKitImports($wizardId, $texts['import'], $givenBy['import'] ?? []);
        $this->checkPluginsImportable($wizardId, $texts['plug-in'], $texts['import']);

        $plugins = [];
        foreach ($texts['plug-in'] as $id => $module) {
            $plugins[] = ['id' => $id, 'module' => $module];
        }

        return [
            'phrases' => $texts['phrase'],
            'plugins' => $plugins,
            'imports' => $texts['import'],
            'styles' => $styles,
            'extensions' => $extensions,
        ];
    }

    /**
     * List what a wizard's page is given: the frame's own part, then each registered contribution
     *
     * @param string $wizardId
     * @return array<string, WizardContributionInterface> Keyed by how a fault's message names each
     * @throws InvalidDeclarationException When the wizard's contributions are registered wrongly
     */
    private function sources(string $wizardId): array
    {
        $sources = ['the frame' => $this->frame];
        foreach ($this->contributions->forWizard($wizardId) as $name => $contribution) {
            $sources[sprintf('the contribution "%s"', $name)] = $contribution;
        }

        return $sources;
    }

    /**
     * Read every part of one contribution, naming the wizard and the contribution when its own declaration fails
     *
     * @param string $wizardId
     * @param string $source
     * @param WizardContributionInterface $contribution
     * @return array{
     *     array{phrase: array<string, string>, plug-in: array<string, string>, import: array<string, string>},
     *     list<string>,
     *     array<string, JsonData>
     * }
     * @throws InvalidDeclarationException
     */
    private function read(string $wizardId, string $source, WizardContributionInterface $contribution): array
    {
        try {
            return [
                [
                    'phrase' => $contribution->getPhrases(),
                    'plug-in' => $contribution->getPlugins(),
                    'import' => $contribution->getImports(),
                ],
                $contribution->getStyles(),
                $contribution->getExtensionData(),
            ];
        } catch (InvalidDeclarationException $fault) {
            throw new InvalidDeclarationException(
                $fault->getReason(),
                sprintf('The wizard "%s" cannot use %s: %s', $wizardId, $source, $fault->getMessage()),
                $fault
            );
        }
    }

    /**
     * Check that a key or a value is text of the form its kind needs
     *
     * @param string $wizardId
     * @param string $source
     * @param string $kind
     * @param mixed $text What the contribution gave; its type is checked too, whatever the contribution declares
     * @param string $pattern
     * @param string $part What the text is, for the fault: a key, a value or a file id
     * @return string
     * @throws InvalidDeclarationException When the text is not text of that form
     */
    private function checked(
        string $wizardId,
        string $source,
        string $kind,
        mixed $text,
        string $pattern,
        string $part
    ): string {
        if (is_string($text) && preg_match($pattern, $text) === 1) {
            return $text;
        }

        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_CONTRIBUTION,
            sprintf(
                'The wizard "%s" cannot use the %s %s "%s" %s gives.',
                $wizardId,
                $kind,
                $part,
                is_scalar($text) ? (string) $text : get_debug_type($text),
                $source
            )
        );
    }

    /**
     * Check that a plug-in's data is plain JSON data, and encode it to compare it with what another contribution gave
     *
     * @param string $wizardId
     * @param string $source
     * @param string $pluginId
     * @param mixed $data
     * @return string The data encoded as JSON
     * @throws InvalidDeclarationException When the data is not plain JSON data
     * @throws \JsonException Never for data the check lets through
     */
    private function encodedJsonData(string $wizardId, string $source, string $pluginId, mixed $data): string
    {
        if ($this->isJsonData($data, 0)) {
            return json_encode($data, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION);
        }

        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_CONTRIBUTION,
            sprintf(
                'The wizard "%s" cannot use the extension data of the plug-in "%s" %s gives: it must be plain JSON '
                . 'data (arrays, empty objects, UTF-8 text, finite numbers, booleans and null), never an object.',
                $wizardId,
                $pluginId,
                $source
            )
        );
    }

    /**
     * Whether a value is plain JSON data all the way down
     *
     * @param mixed $value
     * @param int $depth How deep the value sits
     * @return bool
     */
    private function isJsonData(mixed $value, int $depth): bool
    {
        if ($depth > self::MAX_DEPTH) {
            return false;
        }
        if ($value === null || is_bool($value) || is_int($value)) {
            return true;
        }
        if (is_float($value)) {
            return is_finite($value);
        }
        if (is_string($value)) {
            return preg_match('//u', $value) === 1;
        }
        if ($value instanceof \stdClass) {
            return get_object_vars($value) === [];
        }
        if (!is_array($value)) {
            return false;
        }
        foreach ($value as $item) {
            if (!$this->isJsonData($item, $depth + 1)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Check that no contribution imports a specifier the page host resolves for the kit
     *
     * @param string $wizardId
     * @param array<string,string> $imports File ids keyed by specifier
     * @param array<string,string> $givenBy The contribution that first gave each specifier
     * @return void
     * @throws InvalidDeclarationException When an import names one of the kit's specifiers
     */
    private function checkNoKitImports(string $wizardId, array $imports, array $givenBy): void
    {
        foreach (array_keys($imports) as $specifier) {
            if (array_key_exists($specifier, IslandPageInterface::KIT_IMPORTS)) {
                throw new InvalidDeclarationException(
                    InvalidDeclarationException::REASON_CONTRIBUTION,
                    sprintf(
                        'The wizard "%s" cannot use the import "%s" %s gives: the admin UI kit resolves that '
                        . 'specifier on every page, so a plug-in imports it without declaring it.',
                        $wizardId,
                        $specifier,
                        $givenBy[$specifier] ?? 'a contribution'
                    )
                );
            }
        }
    }

    /**
     * Check that every plug-in's specifier is imported by the wizard's page
     *
     * @param string $wizardId
     * @param array<string,string> $plugins Specifiers keyed by plug-in id
     * @param array<string,string> $imports File ids keyed by specifier
     * @return void
     * @throws InvalidDeclarationException When a plug-in's specifier is not imported
     */
    private function checkPluginsImportable(string $wizardId, array $plugins, array $imports): void
    {
        foreach ($plugins as $pluginId => $module) {
            if (!array_key_exists($module, $imports)) {
                throw new InvalidDeclarationException(
                    InvalidDeclarationException::REASON_CONTRIBUTION,
                    sprintf(
                        'The plug-in "%s" of the wizard "%s" is loaded as "%s", which no contribution to the wizard '
                        . 'imports.',
                        $pluginId,
                        $wizardId,
                        $module
                    )
                );
            }
        }
    }

    /**
     * Refuse a key two contributions give different values
     *
     * @param string $wizardId
     * @param string $kind
     * @param string $key
     * @param string $first The contribution that gave it first
     * @param string $second The contribution that gave it again
     * @return never
     * @throws InvalidDeclarationException
     */
    private function clash(string $wizardId, string $kind, string $key, string $first, string $second): never
    {
        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_CONTRIBUTION_CLASH,
            sprintf(
                'The wizard "%s" is given the %s "%s" with different values by %s and %s; a contribution may not '
                . 'replace another\'s.',
                $wizardId,
                $kind,
                $key,
                $first,
                $second
            )
        );
    }
}
