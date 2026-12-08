import { Pagination } from "@douyinfe/semi-ui-19";
import { useCreationPagination } from "@/hooks/use-creation-pagination";

interface PanelFooterProps {
  changePage: (page: number) => void;
}

function PanelFooter({ changePage }: PanelFooterProps) {
  const creationPagination = useCreationPagination();

  return (
    <div className="dd-panel-footer">
      <span className="dd-panel-footer-hint">
        勾选后可批量下载，删除仅在本机隐藏
      </span>
      <Pagination
        onPageChange={changePage}
        showQuickJumper
        hideOnSinglePage
        className="dd:self-center"
        total={creationPagination.totalItems}
        pageSize={creationPagination.pageSize}
        currentPage={creationPagination.currentPage}
      ></Pagination>
    </div>
  );
}

export default PanelFooter;