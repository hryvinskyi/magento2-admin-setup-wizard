<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;

/**
 * A contribution declared as `di.xml` data alone, so a module contributes to a wizard's page without a class
 *
 * A module declares a virtual type of this class with its five arguments and registers it in the wizard's
 * `contributions`. Mark each phrase `translate="true"` so the translation collector finds it: the object manager hands
 * the text over in the source language, and it is translated each time it is read, into the locale of the request
 * reading it. Nothing is checked when the object is built, since a contribution is built with every other wizard's;
 * each part is checked when it is read.
 *
 * @phpstan-import-type JsonData from WizardContributionInterface
 */
class Contribution implements WizardContributionInterface
{
    /**
     * @param array<mixed> $phrases Text in the source language, keyed by phrase key
     * @param array<mixed> $plugins Bare module specifiers, keyed by plug-in id
     * @param array<mixed> $imports File ids, keyed by bare specifier
     * @param array<mixed> $styles Stylesheet file ids, in the order they are linked; the item names are not used
     * @param array<mixed> $extensionData Plain JSON data, keyed by plug-in id
     */
    public function __construct(
        private readonly array $phrases = [],
        private readonly array $plugins = [],
        private readonly array $imports = [],
        private readonly array $styles = [],
        private readonly array $extensionData = []
    ) {
    }

    /**
     * @inheritDoc
     *
     * @phpstan-impure The answer follows the locale active when it is read
     */
    public function getPhrases(): array
    {
        return array_map(
            static fn (string $text): string => (string) __($text),
            $this->texts('phrase', $this->phrases)
        );
    }

    /**
     * @inheritDoc
     */
    public function getPlugins(): array
    {
        return $this->texts('plug-in', $this->plugins);
    }

    /**
     * @inheritDoc
     */
    public function getImports(): array
    {
        return $this->texts('import', $this->imports);
    }

    /**
     * @inheritDoc
     */
    public function getStyles(): array
    {
        $styles = [];
        foreach ($this->styles as $name => $fileId) {
            if (!is_string($fileId)) {
                $this->refuse('stylesheet', (string) $name, 'is not text');
            }
            $styles[] = $fileId;
        }

        return $styles;
    }

    /**
     * @inheritDoc
     */
    public function getExtensionData(): array
    {
        $data = [];
        foreach ($this->extensionData as $pluginId => $value) {
            if (!is_string($pluginId)) {
                $this->refuse('extension data', (string) $pluginId, 'is not keyed by a plug-in id');
            }
            $data[$pluginId] = $this->jsonData($pluginId, $value);
        }

        return $data;
    }

    /**
     * Read entries that are text keyed by text
     *
     * @param string $kind What the entries are, for the refusal
     * @param array<mixed> $entries
     * @return array<string, string>
     * @throws InvalidDeclarationException When an entry is not text keyed by text
     */
    private function texts(string $kind, array $entries): array
    {
        $texts = [];
        foreach ($entries as $key => $text) {
            if (!is_string($key) || !is_string($text)) {
                $this->refuse($kind, (string) $key, 'is not text keyed by text');
            }
            $texts[$key] = $text;
        }

        return $texts;
    }

    /**
     * Read one plug-in's data as far as its top level: the merger checks the rest
     *
     * @param string $pluginId
     * @param mixed $value
     * @return JsonData
     * @throws InvalidDeclarationException When the value is no kind of JSON data
     */
    private function jsonData(string $pluginId, mixed $value): array|\stdClass|string|int|float|bool|null
    {
        if (is_array($value) || $value instanceof \stdClass || is_scalar($value) || $value === null) {
            return $value;
        }

        $this->refuse('extension data', $pluginId, 'is not JSON data');
    }

    /**
     * Refuse an entry of the declaration
     *
     * @param string $kind
     * @param string $key
     * @param string $problem
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuse(string $kind, string $key, string $problem): never
    {
        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_CONTRIBUTION,
            sprintf('The %s "%s" of a contribution %s.', $kind, $key, $problem)
        );
    }
}
