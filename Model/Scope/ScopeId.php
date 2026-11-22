<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Scope;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidScopeIdException;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;

/**
 * A scope id read from its text, refused unless it is `default`, or `website:` or `store:` followed by a positive
 * whole number of up to ten digits without leading zeros
 */
class ScopeId implements ScopeIdInterface
{
    private const PATTERN = '/^(website|store):([1-9][0-9]{0,9})$/D';

    /**
     * @var ScopeType
     */
    private readonly ScopeType $type;

    /**
     * @var int
     */
    private readonly int $id;

    /**
     * @param string $value The scope id as a wizard writes it
     * @throws InvalidScopeIdException When the text is not a scope id
     */
    public function __construct(string $value)
    {
        if ($value === ScopeTreeInterface::DEFAULT_SCOPE) {
            $this->type = ScopeType::Default;
            $this->id = 0;

            return;
        }
        if (preg_match(self::PATTERN, $value, $parts) !== 1) {
            throw new InvalidScopeIdException($value);
        }
        $this->type = ScopeType::from($parts[1]);
        $this->id = (int) $parts[2];
    }

    /**
     * @inheritDoc
     */
    public function getType(): ScopeType
    {
        return $this->type;
    }

    /**
     * @inheritDoc
     */
    public function getId(): int
    {
        return $this->id;
    }

    /**
     * @inheritDoc
     */
    public function toString(): string
    {
        if ($this->type === ScopeType::Default) {
            return ScopeTreeInterface::DEFAULT_SCOPE;
        }

        return $this->type->value . ':' . $this->id;
    }
}
