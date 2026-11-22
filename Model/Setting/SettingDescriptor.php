<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;

/**
 * A setting's description, valid by construction; built through SettingDescriptorFactoryInterface by the settings
 * registry
 *
 * The key is lower-case letters, digits and underscores; the path has at least three segments of letters, digits and
 * underscores; the kind is named; the step id is lower-case letters, digits, underscores and hyphens; a pattern is
 * never empty; a lower bound is never above an upper bound. Anything else is refused when the description is created.
 */
class SettingDescriptor implements SettingDescriptorInterface
{
    private const KEY_PATTERN = '/^[a-z0-9_]+$/D';
    private const PATH_PATTERN = '#^[A-Za-z0-9_]+(?:/[A-Za-z0-9_]+){2,}$#D';
    private const STEP_PATTERN = '/^[a-z0-9_-]+$/D';

    /**
     * @param string $key
     * @param string $path
     * @param string $kind
     * @param string $step
     * @param string|null $pattern
     * @param bool $caseInsensitive
     * @param int|null $min
     * @param int|null $max
     * @throws InvalidDeclarationException When the key, the path, the kind, the step, the pattern or the bounds are
     *     unusable
     */
    public function __construct(
        private readonly string $key,
        private readonly string $path,
        private readonly string $kind,
        private readonly string $step,
        private readonly ?string $pattern = null,
        private readonly bool $caseInsensitive = false,
        private readonly ?int $min = null,
        private readonly ?int $max = null
    ) {
        if (preg_match(self::KEY_PATTERN, $key) !== 1) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_SETTING_KEY,
                sprintf('"%s" is not a setting key: use lower-case letters, digits and underscores.', $key)
            );
        }
        if (preg_match(self::PATH_PATTERN, $path) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_PATH,
                sprintf('needs a config path of at least three segments, not "%s"', $path)
            );
        }
        if ($kind === '') {
            $this->refuse(InvalidDeclarationException::REASON_KIND, 'needs a kind');
        }
        if (preg_match(self::STEP_PATTERN, $step) !== 1) {
            $this->refuse(
                InvalidDeclarationException::REASON_STEP,
                'needs a step id of lower-case letters, digits, underscores and hyphens'
            );
        }
        if ($pattern === '') {
            $this->refuse(InvalidDeclarationException::REASON_PATTERN, 'names an empty pattern');
        }
        if ($min !== null && $max !== null && $min > $max) {
            $this->refuse(InvalidDeclarationException::REASON_BOUNDS, 'has a lower bound above its upper bound');
        }
    }

    /**
     * @inheritDoc
     */
    public function getKey(): string
    {
        return $this->key;
    }

    /**
     * @inheritDoc
     */
    public function getPath(): string
    {
        return $this->path;
    }

    /**
     * @inheritDoc
     */
    public function getKind(): string
    {
        return $this->kind;
    }

    /**
     * @inheritDoc
     */
    public function getStep(): string
    {
        return $this->step;
    }

    /**
     * @inheritDoc
     */
    public function getPattern(): ?string
    {
        return $this->pattern;
    }

    /**
     * @inheritDoc
     */
    public function isCaseInsensitive(): bool
    {
        return $this->caseInsensitive;
    }

    /**
     * @inheritDoc
     */
    public function getMin(): ?int
    {
        return $this->min;
    }

    /**
     * @inheritDoc
     */
    public function getMax(): ?int
    {
        return $this->max;
    }

    /**
     * Refuse the description, naming the setting
     *
     * @param string $reason
     * @param string $problem
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuse(string $reason, string $problem): never
    {
        throw new InvalidDeclarationException($reason, sprintf('The setting "%s" %s.', $this->key, $problem));
    }
}
