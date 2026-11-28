"use client";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight, Circle } from "lucide-react";
import { cn } from "@src/lib/utils";
export const DropdownMenu = Menu.Root;
export const DropdownMenuTrigger = Menu.Trigger;
export const DropdownMenuGroup = Menu.Group;
export const DropdownMenuPortal = Menu.Portal;
export const DropdownMenuSub = Menu.Sub;
export const DropdownMenuRadioGroup = Menu.RadioGroup;
export function DropdownMenuContent({ className, sideOffset = 4, ...props }: React.ComponentProps<typeof Menu.Content>) { return <Menu.Portal><Menu.Content sideOffset={sideOffset} className={cn("z-50 min-w-32 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md", className)} {...props}/></Menu.Portal>; }
export function DropdownMenuItem({ className, inset, ...props }: React.ComponentProps<typeof Menu.Item> & { inset?: boolean }) { return <Menu.Item className={cn("relative flex min-h-9 cursor-default select-none items-center rounded-sm px-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50", inset && "pl-8", className)} {...props}/>; }
export function DropdownMenuCheckboxItem({ className, children, checked, ...props }: React.ComponentProps<typeof Menu.CheckboxItem>) { return <Menu.CheckboxItem checked={checked} className={cn("relative flex min-h-9 cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50", className)} {...props}><span className="absolute left-2">{checked === "indeterminate" ? <Circle className="size-3"/> : <Check className="size-3"/>}</span>{children}</Menu.CheckboxItem>; }
export function DropdownMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof Menu.RadioItem>) { return <Menu.RadioItem className={cn("relative flex min-h-9 cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50", className)} {...props}><span className="absolute left-2"><Menu.ItemIndicator><Circle className="size-2 fill-current"/></Menu.ItemIndicator></span>{children}</Menu.RadioItem>; }
export const DropdownMenuLabel = ({ className, inset, ...props }: React.ComponentProps<typeof Menu.Label> & { inset?: boolean }) => <Menu.Label className={cn("px-2 py-1.5 text-xs font-semibold", inset && "pl-8", className)} {...props}/>;
export const DropdownMenuSeparator = ({ className, ...props }: React.ComponentProps<typeof Menu.Separator>) => <Menu.Separator className={cn("-mx-1 my-1 h-px bg-muted", className)} {...props}/>;
export const DropdownMenuShortcut = ({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) => <span className={cn("ml-auto text-xs tracking-widest opacity-60", className)} {...props}/>;
export function DropdownMenuSubTrigger({ className, children, inset, ...props }: React.ComponentProps<typeof Menu.SubTrigger> & { inset?: boolean }) { return <Menu.SubTrigger className={cn("flex min-h-9 items-center rounded-sm px-2 text-sm outline-none focus:bg-accent data-[state=open]:bg-accent", inset && "pl-8", className)} {...props}>{children}<ChevronRight className="ml-auto size-4"/></Menu.SubTrigger>; }
export function DropdownMenuSubContent({ className, ...props }: React.ComponentProps<typeof Menu.SubContent>) { return <Menu.Portal><Menu.SubContent className={cn("z-50 min-w-32 overflow-hidden rounded-md border bg-popover p-1 shadow-md", className)} {...props}/></Menu.Portal>; }
