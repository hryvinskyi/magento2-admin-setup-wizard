<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Fake;

use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;

/**
 * A contribution that gives exactly what it is told to, whether the merger can use it or not
 *
 * @phpstan-import-type JsonData from WizardContributionInterface
 */
class ContributionFake implements WizardContributionInterface
{
    /**
     * @param array<string, string> $phrases
     * @param array<string, string> $plugins
     * @param array<string, string> $imports
     * @param list<string> $styles
     * @param array<string, JsonData> $extensionData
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
        return $this->phrases;
    }

    /**
     * @inheritDoc
     */
    public function getPlugins(): array
    {
        return $this->plugins;
    }

    /**
     * @inheritDoc
     */
    public function getImports(): array
    {
        return $this->imports;
    }

    /**
     * @inheritDoc
     */
    public function getStyles(): array
    {
        return $this->styles;
    }

    /**
     * @inheritDoc
     */
    public function getExtensionData(): array
    {
        return $this->extensionData;
    }
}
