import type { SVGProps } from "react";

/*
 * 这里放界面用到的所有小图标。它们都是自己写的内联 SVG，不依赖图标库或网络请求。
 *
 * 关键写法说明：
 *   stroke="currentColor" 让线条颜色跟随父元素的文字颜色（CSS 的 color）。
 *   所以按钮状态改变颜色时，图标也会自动一起变，不需要为每个图标单独写颜色。
 *   aria-hidden="true" 告诉读屏软件「跳过这个图标」——因为旁边的按钮已经有文字标签了。
 */

type IconProps = SVGProps<SVGSVGElement>;

/** 所有图标共享的外框和画线样式，减少重复。 */
function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** 对勾：用在品牌标志、勾选框和空状态插画里。 */
export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5 12.5 4.2 4.2L19 7.5" />
    </Icon>
  );
}

/** 加号：放在输入框左侧，提示「在这里新增」。 */
export function PlusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

/** 铅笔：编辑一条待办的标题。 */
export function PencilIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </Icon>
  );
}

/** 垃圾桶：删除一条待办。 */
export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="m19 6-1 14H6L5 6M10 11v5M14 11v5" />
    </Icon>
  );
}

/** 日历：显示在右上角的日期标签里。 */
export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </Icon>
  );
}

/** 警示三角：数据库连不上时的错误页使用。 */
export function AlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </Icon>
  );
}

/** 放大镜：标题关键词搜索框使用。 */
export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </Icon>
  );
}

/** 叉号：清除搜索词或截止日期使用。 */
export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M18 6 6 18M6 6l12 12" />
    </Icon>
  );
}
