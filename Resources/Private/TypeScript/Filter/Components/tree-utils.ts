export type TreeValue = string | number;

export type TreeItemLike = {
  value: TreeValue;
  parentUid: TreeValue | null;
};

export function normalizeTreeSelection(
  items: TreeItemLike[],
  activeItems: TreeValue[],
): TreeValue[] {
  const selectedValues = new Set(activeItems);

  // A selected parent represents the complete subtree, including children
  // that may have been added since the selection was persisted.
  for (const item of items) {
    if (!selectedValues.has(item.value)) {
      continue;
    }

    getDescendantValues(items, item.value).forEach((value) => {
      selectedValues.add(value);
    });
  }

  // Rebuild parent selection from the complete descendant state, starting at
  // the deepest levels so nested trees are handled consistently.
  [...items].reverse().forEach((item) => {
    const descendantValues = getDescendantValues(items, item.value);

    if (descendantValues.length === 0) {
      return;
    }

    if (descendantValues.every((value) => selectedValues.has(value))) {
      selectedValues.add(item.value);
    } else {
      selectedValues.delete(item.value);
    }
  });

  return items
    .filter((item) => selectedValues.has(item.value))
    .map((item) => item.value);
}

export function updateTreeSelection(
  activeItems: TreeValue[],
  items: TreeItemLike[],
  value: TreeValue,
  selected: boolean,
): TreeValue[] {
  const descendantValues = getDescendantValues(items, value);
  const selectedValues = new Set(activeItems);

  if (selected) {
    selectedValues.add(value);
    descendantValues.forEach((descendantValue) => {
      selectedValues.add(descendantValue);
    });
  } else {
    selectedValues.delete(value);
    descendantValues.forEach((descendantValue) => {
      selectedValues.delete(descendantValue);
    });

    getAncestorValues(items, value).forEach((ancestorValue) => {
      selectedValues.delete(ancestorValue);
    });
  }

  return normalizeTreeSelection(items, [...selectedValues]);
}

export function getDescendantValues(
  items: TreeItemLike[],
  parentValue: TreeValue,
): TreeValue[] {
  const descendants: TreeValue[] = [];
  const pending = [parentValue];

  while (pending.length > 0) {
    const currentValue = pending.pop();

    if (currentValue === undefined) {
      continue;
    }

    for (const item of items) {
      if (item.parentUid !== currentValue) {
        continue;
      }

      descendants.push(item.value);
      pending.push(item.value);
    }
  }

  return descendants;
}

function getAncestorValues(
  items: TreeItemLike[],
  value: TreeValue,
): TreeValue[] {
  const ancestors: TreeValue[] = [];
  let currentValue = value;

  while (true) {
    const item = items.find((candidate) => candidate.value === currentValue);

    if (!item || item.parentUid === null) {
      return ancestors;
    }

    ancestors.push(item.parentUid);
    currentValue = item.parentUid;
  }
}

export function updateTreeExpansion(
  expandedItems: Record<TreeValue, boolean>,
  value: TreeValue,
  expanded: boolean,
): Record<TreeValue, boolean> {
  return {
    ...expandedItems,
    [value]: expanded,
  };
}
