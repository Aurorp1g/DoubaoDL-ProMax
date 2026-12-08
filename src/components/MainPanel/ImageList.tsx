import ImageCard from "./ImageCard";
import { useConvs } from "@/hooks/use-convs";
import { db } from "@/db";
import { Empty } from "@douyinfe/semi-ui-19";
import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useCreationPagination } from "@/hooks/use-creation-pagination";

interface ImageListProps {
  className?: string;
}

function ImageList({ className }: ImageListProps) {
  const convs = useConvs();
  const { totalItems, currentPage, pageSize } = useCreationPagination();
  const downloadedArray = useLiveQuery(() => db.downloaded.toArray(), []);
  const downloadedUrls = useMemo(
    () => new Set(downloadedArray?.map((item) => item.url) ?? []),
    [downloadedArray],
  );

  const rangeText = useMemo(() => {
    if (totalItems === 0) return "共 0 项";
    const start = (currentPage - 1) * pageSize + 1;
    const end = Math.min(currentPage * pageSize, totalItems);
    return `第 ${start} - ${end} 项 / 共 ${totalItems} 项`;
  }, [currentPage, pageSize, totalItems]);

  const BodyContent = useMemo(() => {
    if (convs.length > 0) {
      return (
        <div
          className={`${className} dd-panel-grid dd:grid dd:grid-cols-4`}
        >
          {convs.map((conv, index) => (
            <ImageCard key={index} conv={conv} downloadedUrls={downloadedUrls} />
          ))}
        </div>
      );
    }
    return (
      <div className="dd-panel-empty">
        <Empty description="当前筛选条件下暂无资源" />
      </div>
    );
  }, [convs, downloadedUrls, className]);

  return (
    <div id="dd-modal-popup-container" className="dd-panel-body">
      <div className="dd-panel-body-head">
        <span className="dd-panel-body-title">资源列表</span>
        <span className="dd-panel-body-count">{rangeText}</span>
      </div>
      {BodyContent}
    </div>
  );
}

export default ImageList;