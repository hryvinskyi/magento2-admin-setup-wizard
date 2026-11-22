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
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownSettingException;
use Hryvinskyi\AdminSetupWizard\Api\PatternTranslatorInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorFactoryInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingDescriptorsInterface;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindsInterface;

/**
 * The settings other modules add to the `descriptors` argument in their global `etc/di.xml`, as pure data
 *
 * Item name: the wizard id; item: an array whose item names are the setting keys and whose items are arrays with
 * `path`, `kind` and `step` (text, required), and optionally `pattern` (a PCRE pattern with its delimiters),
 * `case_insensitive` (a boolean) and `min` and `max` (whole numbers). A key the declaration does not know is refused,
 * so a typo is never silently ignored.
 *
 * A wizard's settings are read and checked the first time that wizard's settings are asked for, and kept for the rest
 * of the request: a declaration of the wrong shape, a kind no module registered, a pattern the browser cannot use, or
 * a second setting stored under the same path fails that wizard alone, with an InvalidDeclarationException naming the
 * wizard and the setting. Two wizards may store a setting under the same path.
 */
class SettingDescriptors implements SettingDescriptorsInterface
{
    private const KNOWN_KEYS = ['path', 'kind', 'step', 'pattern', 'case_insensitive', 'min', 'max'];

    /**
     * @var array<string, array<string, SettingDescriptorInterface>>
     */
    private array $built = [];

    /**
     * @param SettingDescriptorFactoryInterface $descriptorFactory
     * @param SettingKindsInterface $kinds
     * @param PatternTranslatorInterface $patternTranslator
     * @param array<mixed> $descriptors Each wizard's settings keyed by setting key, keyed by wizard id
     */
    public function __construct(
        private readonly SettingDescriptorFactoryInterface $descriptorFactory,
        private readonly SettingKindsInterface $kinds,
        private readonly PatternTranslatorInterface $patternTranslator,
        private readonly array $descriptors = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function forWizard(string $wizardId): array
    {
        return array_values($this->byKey($wizardId));
    }

    /**
     * @inheritDoc
     */
    public function get(string $wizardId, string $key): SettingDescriptorInterface
    {
        return $this->byKey($wizardId)[$key] ?? throw new UnknownSettingException($wizardId, $key);
    }

    /**
     * Get a wizard's settings keyed by setting key, reading and checking them the first time
     *
     * @param string $wizardId
     * @return array<string, SettingDescriptorInterface> In declaration order
     * @throws InvalidDeclarationException
     */
    private function byKey(string $wizardId): array
    {
        return $this->built[$wizardId] ??= $this->read($wizardId, $this->descriptors[$wizardId] ?? []);
    }

    /**
     * Read and check every setting declared for a wizard
     *
     * @param string $wizardId
     * @param mixed $declarations
     * @return array<string, SettingDescriptorInterface>
     * @throws InvalidDeclarationException
     */
    private function read(string $wizardId, mixed $declarations): array
    {
        if (!is_array($declarations)) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_DECLARATION,
                sprintf('The settings of the wizard "%s" are declared as something other than an array.', $wizardId)
            );
        }
        $byKey = [];
        $keysByPath = [];
        foreach ($declarations as $key => $declaration) {
            $key = (string) $key;
            $descriptor = $this->descriptor($wizardId, $key, $declaration);
            $path = $descriptor->getPath();
            if (isset($keysByPath[$path])) {
                throw new InvalidDeclarationException(
                    InvalidDeclarationException::REASON_DUPLICATE_PATH,
                    sprintf(
                        'The settings "%s" and "%s" of the wizard "%s" are both stored under %s.',
                        $keysByPath[$path],
                        $key,
                        $wizardId,
                        $path
                    )
                );
            }
            $keysByPath[$path] = $key;
            $byKey[$key] = $descriptor;
        }

        return $byKey;
    }

    /**
     * Build one setting from its declaration and check that its kind is registered and its pattern travels
     *
     * @param string $wizardId
     * @param string $key
     * @param mixed $declaration
     * @return SettingDescriptorInterface
     * @throws InvalidDeclarationException
     */
    private function descriptor(string $wizardId, string $key, mixed $declaration): SettingDescriptorInterface
    {
        if (!is_array($declaration)) {
            $this->refuse($wizardId, $key, 'is declared as something other than an array');
        }
        $unknown = array_diff(array_map('strval', array_keys($declaration)), self::KNOWN_KEYS);
        if ($unknown !== []) {
            $this->refuse($wizardId, $key, sprintf('declares unknown keys: %s', implode(', ', $unknown)));
        }
        $path = $this->text($wizardId, $key, 'path', $declaration['path'] ?? null);
        $kind = $this->text($wizardId, $key, 'kind', $declaration['kind'] ?? null);
        $step = $this->text($wizardId, $key, 'step', $declaration['step'] ?? null);
        $pattern = $this->optionalText($wizardId, $key, 'pattern', $declaration['pattern'] ?? null);
        $caseInsensitive = $this->flag($wizardId, $key, $declaration['case_insensitive'] ?? false);
        $min = $this->bound($wizardId, $key, 'min', $declaration['min'] ?? null);
        $max = $this->bound($wizardId, $key, 'max', $declaration['max'] ?? null);
        try {
            $descriptor = $this->descriptorFactory->create(
                $key,
                $path,
                $kind,
                $step,
                $pattern,
                $caseInsensitive,
                $min,
                $max
            );
        } catch (InvalidDeclarationException $refusal) {
            throw new InvalidDeclarationException(
                $refusal->getReason(),
                sprintf('The wizard "%s": %s', $wizardId, $refusal->getMessage()),
                $refusal
            );
        }
        $this->checkKind($wizardId, $descriptor);
        $this->checkPattern($wizardId, $descriptor);

        return $descriptor;
    }

    /**
     * Refuse a kind no module registered, or registered wrongly
     *
     * @param string $wizardId
     * @param SettingDescriptorInterface $descriptor
     * @return void
     * @throws InvalidDeclarationException
     */
    private function checkKind(string $wizardId, SettingDescriptorInterface $descriptor): void
    {
        try {
            $this->kinds->get($descriptor->getKind());
        } catch (InvalidDeclarationException $refusal) {
            throw new InvalidDeclarationException(
                $refusal->getReason(),
                sprintf(
                    'The setting "%s" of the wizard "%s": %s',
                    $descriptor->getKey(),
                    $wizardId,
                    $refusal->getMessage()
                ),
                $refusal
            );
        }
    }

    /**
     * Refuse a pattern the browser would read differently from the server
     *
     * @param string $wizardId
     * @param SettingDescriptorInterface $descriptor
     * @return void
     * @throws InvalidDeclarationException
     */
    private function checkPattern(string $wizardId, SettingDescriptorInterface $descriptor): void
    {
        $pattern = $descriptor->getPattern();
        if ($pattern === null) {
            return;
        }
        try {
            $this->patternTranslator->toEcmaScript($pattern);
        } catch (\InvalidArgumentException $untranslatable) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_PATTERN,
                sprintf(
                    'The setting "%s" of the wizard "%s" has a pattern the browser cannot use: %s',
                    $descriptor->getKey(),
                    $wizardId,
                    $untranslatable->getMessage()
                ),
                $untranslatable
            );
        }
    }

    /**
     * Read a required text value of a declaration
     *
     * @param string $wizardId
     * @param string $key
     * @param string $name
     * @param mixed $value
     * @return string
     * @throws InvalidDeclarationException When the value is not text
     */
    private function text(string $wizardId, string $key, string $name, mixed $value): string
    {
        if (!is_string($value)) {
            $this->refuse($wizardId, $key, sprintf('needs "%s" as text', $name));
        }

        return $value;
    }

    /**
     * Read an optional text value of a declaration
     *
     * @param string $wizardId
     * @param string $key
     * @param string $name
     * @param mixed $value
     * @return string|null Null when absent
     * @throws InvalidDeclarationException When the value is neither absent nor text
     */
    private function optionalText(string $wizardId, string $key, string $name, mixed $value): ?string
    {
        return $value === null ? null : $this->text($wizardId, $key, $name, $value);
    }

    /**
     * Read the case-insensitivity of a declaration
     *
     * @param string $wizardId
     * @param string $key
     * @param mixed $value
     * @return bool
     * @throws InvalidDeclarationException When the value is not a boolean
     */
    private function flag(string $wizardId, string $key, mixed $value): bool
    {
        if (!is_bool($value)) {
            $this->refuse($wizardId, $key, 'needs "case_insensitive" as a boolean');
        }

        return $value;
    }

    /**
     * Read an optional numeric bound of a declaration
     *
     * @param string $wizardId
     * @param string $key
     * @param string $name
     * @param mixed $value
     * @return int|null Null when absent
     * @throws InvalidDeclarationException When the value is neither absent nor a whole number
     */
    private function bound(string $wizardId, string $key, string $name, mixed $value): ?int
    {
        if ($value === null) {
            return null;
        }
        $bound = filter_var($value, FILTER_VALIDATE_INT);
        if (!is_int($bound)) {
            $this->refuse($wizardId, $key, sprintf('needs "%s" as a whole number', $name));
        }

        return $bound;
    }

    /**
     * Refuse a declaration that cannot be read, naming the wizard and the setting
     *
     * @param string $wizardId
     * @param string $key
     * @param string $problem
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuse(string $wizardId, string $key, string $problem): never
    {
        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_DECLARATION,
            sprintf('The setting "%s" of the wizard "%s" %s.', $key, $wizardId, $problem)
        );
    }
}
