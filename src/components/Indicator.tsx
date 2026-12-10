import { useState } from "react";
import logo from "../assets/logo.png";

export const Indicator = (props: { onClick: () => void; hidden?: boolean }) => {
  const [position, setPosition] = useState<{
    top: string;
  }>({
    top: localStorage.getItem("top") || "33%",
  });

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    const { clientY } = e;
    const top = `${clientY}px`;
    setPosition({
      top,
    });
  };

  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>) => {
    const { clientY } = e;
    localStorage.setItem("top", `${clientY}px`);
    setPosition({ top: `${clientY}px` });
  };

  if (props.hidden) return null;

  return (
    <div
      onClick={props.onClick}
      onDrag={(e) => handleDrag(e)}
      onDragEnd={(e) => handleDragEnd(e)}
      draggable="true"
      className="dd-indicator dd:absolute dd:-right-5 dd:z-99999 dd:bg-white 
            dd:rounded-[36px_0_0_36px] dd:shadow-[0_2px_12px_rgba(15,23,42,0.18)]
            dd:border dd:border-r-0 dd:border-[#eef1f6]
            dd:w-14 dd:h-9 dd:cursor-pointer 
            dd:transition-all dd:duration-200 dd:ease-in-out dd:select-none
            dd:hover:shadow-[0_4px_18px_rgba(15,23,42,0.24)] dd:hover:-translate-x-0.5
            dd:active:scale-95
            dd:flex dd:items-center"
      style={{ top: position.top }}
    >
      <img
        className="dd:select-none dd:w-6.5 dd:h-6.5"
        style={{ marginLeft: "3px" }}
        src={logo}
      />
    </div>
  );
};