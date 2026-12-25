import { Skeleton, Table } from "@heroui/react";


/**
 * Rows that stand in for a table's own while they load.
 */
export function renderLoadingRows(columnCount: number) {
  return [1, 2, 3].map((row) => (
    <Table.Row key={row} id={`loading_${row}`}>
      {Array.from({ length: columnCount }, (_, column) => (
        <Table.Cell key={column}>
          <Skeleton
            className={`my-2.5 h-4 w-24 rounded-full ${column === columnCount - 1 ? "ms-auto" : ""}`}
          />
        </Table.Cell>
      ))}
    </Table.Row>
  ));
}
