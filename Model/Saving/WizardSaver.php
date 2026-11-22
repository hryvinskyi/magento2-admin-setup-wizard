<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Api\ConfigGroupsBuilderInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\SectionWriterInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSaverInterface;
use Magento\Framework\Exception\LocalizedException;
use Psr\Log\LoggerInterface;

/**
 * Has the request checked whole, then saves it with one configuration save per scope and section
 *
 * Every configuration save re-reads the configuration every process shares, twice, and announces the section's
 * change, so a scope's changes are saved together: the default scope first, then websites, then store views, each
 * scope's changes in request order. When a scope's save fails, its changes are saved again one by one, so each reports
 * its own outcome and the others still land. That repeat is safe: a save removes its inherited rows before it writes,
 * a refused value undoes only the writes, and removing a row that is already gone does nothing.
 *
 * A change at a scope fixed for its setting is not attempted. A refusal by a field's own save rule (a localized
 * exception, which the configuration page shows to the person saving as well) is reported with its message; anything
 * else is logged with the scope and the setting key — never the value, which may be a secret — and reported without a
 * message.
 *
 * @phpstan-import-type Result from WizardSaverInterface
 * @phpstan-import-type PlannedChange from ChangePlannerInterface
 */
class WizardSaver implements WizardSaverInterface
{
    /**
     * @param ChangePlannerInterface $planner
     * @param ConfigGroupsBuilderInterface $groupsBuilder
     * @param SectionWriterInterface $sectionWriter
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly ChangePlannerInterface $planner,
        private readonly ConfigGroupsBuilderInterface $groupsBuilder,
        private readonly SectionWriterInterface $sectionWriter,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function save(string $wizardId, array $changes): array
    {
        $plan = $this->planner->plan($wizardId, $changes);
        $results = [];
        foreach ($plan['scopes'] as $scopeId) {
            $attempted = [];
            foreach ($plan['changes'] as $index => $change) {
                if ($change['scope'] !== $scopeId) {
                    continue;
                }
                if ($change['locked']) {
                    $results[$index] = $this->failed($change, self::REASON_LOCKED);
                    continue;
                }
                $attempted[$index] = $change;
            }
            $results = array_replace($results, $this->saveScope($attempted));
        }
        ksort($results);

        return array_values($results);
    }

    /**
     * Save a scope's changes together, falling back to one by one when that fails
     *
     * @param array<int,PlannedChange> $changes Keyed by position in the request
     * @return array<int, Result> Keyed by position in the request
     */
    private function saveScope(array $changes): array
    {
        if ($changes === []) {
            return [];
        }
        if (count($changes) > 1 && $this->saveTogether($changes)) {
            return array_map(fn (array $change): array => $this->saved($change), $changes);
        }

        $results = [];
        foreach ($changes as $index => $change) {
            $results[$index] = $this->saveOne($change);
        }

        return $results;
    }

    /**
     * Save a scope's changes in one save per section
     *
     * A refusal by a field's save rule is expected and left to the one-by-one saves to report; anything else is
     * logged.
     *
     * @param non-empty-array<int,PlannedChange> $changes Keyed by position in the request; all at one scope
     * @return bool Whether every change was saved
     */
    private function saveTogether(array $changes): bool
    {
        $first = reset($changes);
        try {
            $this->write($first['target'], $changes);
        } catch (LocalizedException) {
            return false;
        } catch (\Throwable $exception) {
            $this->logger->warning(
                'Saving the wizard changes of a scope together failed; saving them one by one.',
                ['scope' => $first['scope'], 'exception' => $exception]
            );

            return false;
        }

        return true;
    }

    /**
     * Save one change on its own
     *
     * @param PlannedChange $change
     * @return Result
     */
    private function saveOne(array $change): array
    {
        try {
            $this->write($change['target'], [$change]);
        } catch (LocalizedException $refusal) {
            return $this->failed($change, self::REASON_REFUSED, $refusal->getMessage());
        } catch (\Throwable $exception) {
            $this->logger->error(
                'A wizard change could not be saved.',
                ['scope' => $change['scope'], 'key' => $change['key'], 'exception' => $exception]
            );

            return $this->failed($change, self::REASON_ERROR);
        }

        return $this->saved($change);
    }

    /**
     * Write changes of one scope, one configuration save per section
     *
     * @param ScopeIdInterface $scope
     * @param array<int,PlannedChange> $changes
     * @return void
     * @throws LocalizedException When a field's save rule refuses its value
     * @throws \Exception When the save fails otherwise
     */
    private function write(ScopeIdInterface $scope, array $changes): void
    {
        $fields = [];
        foreach ($changes as $change) {
            array_push($fields, ...$change['fields']);
        }
        foreach ($this->groupsBuilder->build($fields) as $section => $groups) {
            $this->sectionWriter->write($scope, $section, $groups);
        }
    }

    /**
     * Report a change as saved
     *
     * @param PlannedChange $change
     * @return Result
     */
    private function saved(array $change): array
    {
        return ['scope' => $change['scope'], 'key' => $change['key'], 'status' => self::STATUS_SAVED];
    }

    /**
     * Report a change as failed
     *
     * @param PlannedChange $change
     * @param 'locked'|'refused'|'error' $reason
     * @param string|null $message A field's save rule's own message, written for the person saving
     * @return Result
     */
    private function failed(array $change, string $reason, ?string $message = null): array
    {
        $result = [
            'scope' => $change['scope'],
            'key' => $change['key'],
            'status' => self::STATUS_FAILED,
            'reason' => $reason,
        ];
        if ($message !== null) {
            $result['message'] = $message;
        }

        return $result;
    }
}
