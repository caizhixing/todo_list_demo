# TypeScript 语法快速入门（附 Node.js 语法快速入门）

> 如果你已经会一点编程，却被 TypeScript 的类型名词劝退，这份文档就是写给你的。这里尽量说大白话：先说“它是干啥的”，再看代码，最后说明哪里容易踩坑。
>
> 第 1–10 节是 TypeScript，第 11 节是 Node.js。TypeScript 示例在本仓库的 TypeScript 5.9.3、`strict: true` 下做过类型检查；Node.js 示例按本仓库 `package.json` 的 `>=20.12.0` 基线编写。文档总览与其他专题见 [学习文档总目录](./README.md)。

**怎么读：**

- 第 1–6 节按顺序看，边看边把代码敲进 `.ts` 文件，看看编辑器会提示什么。
- 第 7、8 节不用一次背完，用到时回来查；第 9、10 节是报错速查和速查表。
- 第 11 节的 Node.js 内容可以单独看。完全没写过 JavaScript 的话，先记住 `let` / `const`、函数、对象、数组和 `Promise` 就行。

## 目录

1. [心智模型](#1-心智模型)
2. [变量与基础类型](#2-变量与基础类型)
3. [对象、数组和元组](#3-对象数组和元组)
4. [联合类型和类型收窄](#4-联合类型和类型收窄)
5. [类型安全与断言](#5-类型安全与断言)
6. [函数和泛型](#6-函数和泛型)
7. [工具类型与其他语法](#7-工具类型与其他语法)
8. [模块与配置](#8-模块与配置)
9. [常见报错速查](#9-常见报错速查)
10. [速查与练习](#10-速查与练习)
11. [Node.js 语法快速入门](#11-nodejs-语法快速入门)

## 术语中英对照（Glossary）

英文资料里常见的类型名词都列在这里。现在混个脸熟就行，不用背。

| 中文 | 英文 | 大白话 |
| --- | --- | --- |
| 类型注解 | type annotation | 在变量名后面写 `: 类型`，直接告诉编译器它是什么 |
| 类型推断 | type inference | 你不说，编译器自己从初始值猜出类型 |
| 上下文类型 | contextual typing | 别处已经说明了函数类型，回调参数就自动获得类型 |
| 类型别名 | type alias | 用 `type` 给一个类型起个新名字 |
| 联合类型 / 交叉类型 | union type / intersection type | 用 `\|` 表示“或”，用 `&` 表示“同时满足” |
| 字面量类型 | literal type | 不只写 `string`，而是具体到 `"all"` 或 `42` 这样的值 |
| 字面量联合 | literal union；更严谨：union of literal types | 几个具体值用“或”连起来。literal union 是常见简称，不是官方单独定义的类型术语 |
| 判别联合 | discriminated union；也叫 tagged union | 给几种对象形状加一个共同“标签”，看标签就知道是哪种 |
| 判别字段 | discriminant property | 那个当“标签”的字段，比如 `ok` |
| 类型收窄 | narrowing | 用一次运行时判断，让编译器知道变量现在只能是某种类型 |
| 类型守卫 | type guard | 能缩小类型范围的判断，比如 `typeof`、`in` 或自己写的检查函数 |
| 类型谓词 | type predicate | 类型守卫函数的返回类型，写成 `value is T` |
| 穷尽检查 | exhaustiveness checking | 用 `never` 确认“所有情况都处理了，没有漏的” |
| 类型断言 | type assertion | `value as T`，相当于向编译器打包票，不做运行时检查 |
| 非空断言 | non-null assertion operator | 写在值后面的 `!`，告诉编译器“它肯定不是 null 或 undefined” |
| 常量断言 | const assertion | 在值后面写 `as const`，保留具体的字面量类型并设为只读 |
| `satisfies` 运算符 | the `satisfies` operator | 检查值是否符合某个类型，同时保留值本身更精确的类型 |
| 结构类型 | structural typing | 不看类型叫什么名字，只看字段结构对不对得上 |
| 声明合并 | declaration merging | 同名的两个 `interface` 会自动并在一起 |
| 泛型 | generics | 写代码时先空着一个类型位置，用的时候再填具体类型 |
| 类型参数 / 类型实参 | type parameter / type argument | `<T>` 是声明时的占位名字；`Array<string>` 里的 `string` 是实际填进去的类型 |
| 泛型约束 | generic constraint | 限制“能填进来的类型必须满足什么”，例如必须有某个字段 |
| 工具类型 | utility types | `Partial`、`Pick`、`Omit` 这些现成的“类型加工工具” |
| 索引访问类型 | indexed access type | `T["id"]`，取某个字段的类型 |
| `keyof` 类型运算符 | the `keyof` type operator | `keyof T`，得到所有字段名组成的联合 |
| 类型查询 | type query | 写在类型位置上的 `typeof value`，取这个值的类型 |
| 类型擦除 | type erasure | 编译器把类型提示删掉，运行时只剩 JavaScript |
| 枚举 | enum | 给一组常量起名字；有数字枚举（numeric enum）和字符串枚举（string enum） |
| 仅类型导入 | type-only import | 用 `import type` 只导入类型，编译后不会真正加载那个模块 |
| 声明文件 | declaration file | 后缀是 `.d.ts` 的文件，只描述类型，不放可执行代码 |

## 1. 心智模型

**先记住一句话：TypeScript 就是“JavaScript 加一个提前找错的检查员”。**

浏览器和 Node.js 最后运行的还是 JavaScript。你写的 `: string`、`: number` 是给编辑器和 TypeScript 检查器看的。检查器会在程序跑起来之前告诉你：“这里你给了字符串，但函数想要的是数字。”

- **类型提示最后大多会被删掉。** `type`、`interface`、泛型、`as` 都不会变成运行时逻辑，这个事叫**类型擦除（type erasure）**。`class`、`enum` 这类本来就会生成 JavaScript 代码的语法除外。
- **类型检查通过，不等于运行时一定安全。** 用户输入、`JSON.parse` 的结果、网络接口返回的数据，真实长相都可能和你以为的不一样。`as` 只是你单方面告诉检查员“别问了”，它并没有真的去验证。遇到外部数据，还是要老老实实写运行时判断。
- **能猜的，让 TypeScript 自己猜。** 有初始值的局部变量通常不用写类型。真正值得写的，是函数参数、公开的返回值，以及暂时没有初始值的变量。
- **别拿 `any`、`as`、`@ts-ignore` 当橡皮擦。** 红线是在提醒你“你以为的类型和实际类型对不上”。先弄清两边分别是什么，再决定改哪里。

在本仓库根目录可以这样检查类型：

```powershell
npm run typecheck
npx tsc --version
```

`npm run typecheck` 实际执行 `next typegen && tsc --noEmit`，只做检查，不生成文件。自己练习时，把示例放进 `.ts` 文件，用编辑器或 `npx tsc --noEmit` 看结果就行；带 JSX 的代码用 `.tsx` 后缀。

## 2. 变量与基础类型

### 2.1 类型推断和类型注解：它是猜的，还是你告诉它的？

大多数时候，让 TypeScript 自己猜就可以：

```ts
let count = 1; // count 被推断为 number
let message = "hello"; // message 被推断为 string
const fixedId = 7; // 不会重新赋值，推断为字面量类型 7

count = 2;
// count = "2"; // ❌ Type 'string' is not assignable to type 'number'.

let selectedId: number | undefined;
selectedId = 1;

const doneCount: number = 0; // 合法，但这里的 : number 是多余的
```

- `let` 声明的变量可以重新赋值；`const` 声明的名字不能重新指向别的值。但 `const` 对象、数组里的内容仍然能改。想禁止修改里面的内容，要用后面讲的 `readonly`。
- `let count = 1` 得到的是 `number`，因为它以后可能变成别的数字；`const fixedId = 7` 不会变，所以 TypeScript 把它记成具体的 `7`。这叫**字面量类型**，多数时候不用手写。
- 像 `selectedId` 这样先不赋值、以后再用，或者函数参数、函数返回值，才值得写类型注解。每个变量都写反而啰嗦。

### 2.2 基础类型

常用的就下面这几种：

| 类型 | 例子 | 说明 |
| --- | --- | --- |
| `string` | `"todo"`、`` `第 ${n} 条` `` | 文本 |
| `number` | `1`、`3.14`、`NaN`、`Infinity` | 整数和小数都算 `number` |
| `boolean` | `true`、`false` | 真或假 |
| `null` | `null` | 明确表示“这里没有值” |
| `undefined` | `undefined` | 还没赋值，或者这个值不存在 |
| `bigint` | `10n` | 特别大的整数；需要 ES2020+ 的 `target`，本仓库的 `ES2017` 不能用 `10n` 这种写法 |
| `symbol` | `Symbol("id")` | 独一无二的键，入门时可以先跳过 |

在 `strict: true` 下，`null` 和 `undefined` 不会偷偷混进别的类型里：

```ts
let title: string = "学习 TypeScript";
// title = null; // ❌ Type 'null' is not assignable to type 'string'.
```

也就是说，一个变量说是 `string`，它就不能是 `null`。这在刚学的时候可能会让你多写几个判断，但它能挡住很多“跑着跑着突然炸了”的问题。

`any`、`unknown`、`void`、`never` 也有各自的用途，等第 5、6 节用到时再细说。

## 3. 对象、数组和元组

### 3.1 对象类型：先列一张字段清单

**对象类型就是一张字段清单。** 想让它当一个 `Todo`，就得有清单上要求的字段，而且每个字段的类型要对：

```ts
type Todo = {
  readonly id: number;
  title: string;
  completed?: boolean;
};

const todo: Todo = { id: 1, title: "学习 TypeScript" };

todo.title = "复习 TypeScript";
todo.completed = true;
// todo.id = 2; // ❌ Cannot assign to 'id' because it is a read-only property.
// const extra: Todo = { id: 2, title: "x", done: true }; // ❌ 'done' does not exist in type 'Todo'.
```

- `completed?: boolean` 末尾的问号表示“这个字段可以没有”。但真去读它时，它可能是 `boolean`，也可能是 `undefined`，用之前得先判断一下。
- `readonly` 表示不能通过这个类型去改字段。它只在写代码检查时起作用，并没有把运行时的对象冻住。
- TypeScript 是**结构类型（structural typing）**：判断两个类型合不合，主要看字段对不对得上，不太在意类型叫什么名字。另一个类型只要也有 `id`、`title`，就能当 `Todo` 用。不过，直接写一个对象字面量时，清单外多写字段也会报错，这能帮你抓到 `done` 这种拼错的字段名。

### 3.2 数组和元组：一排相同的格子，或几个固定的格子

```ts
const titles: Array<string> = ["学习", "复习"];
const numbers = [1, 2, 3]; // number[]
titles.push("写示例");
// titles.push(1); // ❌ Argument of type 'number' is not assignable to parameter of type 'string'.

const titles2: string[] = ["数组写法"]; // 和 Array<string> 等价
const ids: ReadonlyArray<number> = [1, 2, 3];

const pair: [label: string, count: number] = ["待办", 3];
const readonlyPair: readonly [string, number] = ["只读", 1];
```

- 数组里全是一种类型的东西。`Array<T>` 和 `T[]` 是一回事，选一种顺眼的写法就行；本仓库主要用 `T[]`。
- 在数组类型前面加 `readonly`，或者写成 `ReadonlyArray<T>`，就是**只读数组**，不能 `push`，也不能改里面的元素。
- **元组（tuple）**像一排固定位置、固定数量的小格子：`[string, number]` 的第 0 格是字符串，第 1 格是数字。格子上的 `label`、`count` 只是标签，方便人看。
- 用 `const` 声明数组，不代表数组不能改。数组不能改要靠 `readonly`，不是靠 `const`。

### 3.3 `type` 和 `interface`：起外号和列合同

```ts
interface User {
  id: number;
  name: string;
}

interface Admin extends User {
  permissions: Array<string>;
}

type TodoFilter = "all" | "active" | "completed";
```

`type` 给类型起的新名字叫**类型别名（type alias）**。`type` 和 `interface` 都能描述对象，很多地方可以换着用：

| 想做的事 | `type` | `interface` |
| --- | --- | --- |
| 描述对象结构 | 可以 | 可以 |
| 写联合类型、元组、条件类型 | 可以 | 不可以 |
| 扩展另一个类型 | `type A = B & { ... }` | `interface A extends B { ... }` |
| 同名声明自动合并 | 不可以 | 可以 |

本仓库的约定是：**先用 `type`**。只有在需要给第三方库扩展现有类型，也就是用到**声明合并（declaration merging）**时，才用 `interface`。同一个项目里保持一种主风格就好。

## 4. 联合类型和类型收窄

这一节是重点。日常代码里，你看到最多的就是“这个值可以是 A 或者 B”，以及“怎么确定它现在是 A”。

### 4.1 字面量联合与判别联合

先看“把几个具体的值用竖线连起来”：

```ts
type TodoFilter = "all" | "active" | "completed";

function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${String(value)}`);
}

function getFilterLabel(filter: TodoFilter): string {
  switch (filter) {
    case "all":
      return "全部";
    case "active":
      return "未完成";
    case "completed":
      return "已完成";
    default:
      return assertNever(filter);
  }
}
```

`TodoFilter` 里写的不是笼统的 `string`，而是“只能是这三个值之一”。这样把 `"actve"` 拼错时，编译器马上就能发现。

再看 `getFilterLabel`。每个 `case` 处理一种情况，最后的 `default` 里调用 `assertNever`。`never` 的意思是“不可能存在的值”。如果三种情况都写全了，能走到 `default` 的 `filter` 只剩 `never`，调用就不会报错。要是以后给 `TodoFilter` 加了 `"archived"`，但忘了在 `switch` 里加新分支，那么走到 `default` 的就是 `"archived"`，它不是 `never`，编译器会立刻提醒你漏了一种情况。这种检查叫**穷尽检查（exhaustiveness checking）**。

这种“由几个字面量类型组成的联合类型”，中文常叫**字面量联合**，英文常简称 **literal union**。更严谨的完整说法是 **a union of literal types**。TypeScript 官方文档分别讲 literal types 和 union types，并没有把 literal union 当作一个独立类型术语。

对象也能这样“或”起来。看下面这个例子，一个结果要么成功、要么失败：

```ts
type TitleResult =
  | { ok: true; title: string }
  | { ok: false; error: string };

function validateTitle(input: string): TitleResult {
  const title = input.trim();
  if (title.length === 0) {
    return { ok: false, error: "标题不能为空" };
  }
  return { ok: true, title };
}

const result = validateTitle(" 学习 TypeScript ");
if (result.ok) {
  console.log(result.title.toUpperCase());
} else {
  console.log(result.error.toUpperCase());
}
```

这里 `ok` 是一个“标签”：`true` 表示成功，`false` 表示失败。**这种带共同标签的联合类型叫判别联合（discriminated union），也叫 tagged union；当标签的字段叫判别字段（discriminant property）。**

它的好处很实在：在 `if (result.ok)` 这个分支里，TypeScript 只让你读 `result.title`；到了 `else` 里，只让你读 `result.error`。如果你在成功分支里手滑写了 `result.error`，马上就会被指出来。

### 4.2 常见收窄手段：把可能性一个个排除

**收窄（narrowing）就是让 TypeScript 知道“现在它只能是这种类型了”。**

```ts
function formatId(id: string | number): string {
  if (typeof id === "string") {
    return id.trim(); // 这个分支里 id 是 string
  }
  return id.toFixed(0); // 这里 id 只能是 number
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  return "未知错误";
}
```

`id` 一开始可能是 `string` 也可能是 `number`。但 `typeof id === "string"` 成立的那个 `if` 里面，它一定是字符串，所以能调用 `id.trim()`。如果不成立，而且前面已经 `return` 了，那么走到下一行时就只剩 `number`，所以能调用 `id.toFixed(0)`。

平时常用的判断有：`typeof value === "string"`、`value instanceof Error`、`Array.isArray(value)`、`value === null`、`value !== undefined`，还有 `"title" in value`（检查有没有这个字段）。

这里有两个 JavaScript 的老坑：`typeof null === "object"`，`typeof [] === "object"`。所以判断一个值是不是普通对象时，要同时排除 `null` 和数组。

### 4.3 自定义类型守卫：自己写一个“门卫”

自带的 `typeof`、`in` 不够用时，你可以写个函数告诉 TypeScript：“它通过了我的检查，就按某种类型处理。”

```ts
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const payload: unknown = JSON.parse('{"title":"学习 TypeScript"}');

if (isRecord(payload) && typeof payload.title === "string") {
  console.log(payload.title.toUpperCase());
}
```

`value is Record<string, unknown>` 这个返回类型叫**类型谓词（type predicate）**。它的意思是：这个函数返回 `true` 时，可以把 `value` 当成“用字符串当键、值是 `unknown` 的对象”。这样的函数就是自定义**类型守卫（type guard）**。

注意，打包票是要你自己负责的：函数体必须真的做完检查。而且 `isRecord` 只检查了“它是个普通对象”，并没有检查里面的 `title` 是不是字符串，所以后面还要再加 `typeof payload.title === "string"`。

### 4.4 可选链和空值合并：少写几个 if

```ts
type Profile = {
  nickname?: string;
};

function displayName(profile?: Profile): string {
  return profile?.nickname ?? "匿名用户";
}

console.log(displayName()); // 匿名用户

const count: number | null = 0;
console.log(count ?? 10); // 0：?? 只在 null / undefined 时回退
console.log(count || 10); // 10：|| 会把所有假值都当作回退条件
```

- `profile?.nickname` 是**可选链（optional chaining）**。如果 `profile` 是 `null` 或 `undefined`，整个表达式就直接给 `undefined`，不会因为“不能从空值上读属性”而崩溃。
- `a ?? b` 是**空值合并（nullish coalescing）**。只有 `a` 真的是 `null` 或 `undefined` 时，才用 `b`。
- 为什么不用 `||`？因为 `||` 连 `0`、`""`、`false` 也当成“没有”。`count` 明明是合法的 `0`，用 `count || 10` 却被换成了 `10`。这种时候用 `??` 才对。

## 5. 类型安全与断言

### 5.1 `any` 和 `unknown`：一个是关掉检查，一个是先收下再检查

`any` 会让 TypeScript 放弃检查，而且这个“随便”还会传染给后面的值。`unknown` 则温和得多：什么都能装进来，但用之前必须先看清它是什么。

```ts
let unsafeValue: any = "hello";
unsafeValue = 42;
unsafeValue.notExists(); // 编译不报错，运行时会抛 TypeError

const data: unknown = JSON.parse('{"title":"学习 TypeScript"}');
// console.log(data.title); // ❌ 'data' is of type 'unknown'.

if (typeof data === "object" && data !== null && "title" in data) {
  const title = data.title; // unknown：还不能直接当 string 用
  if (typeof title === "string") {
    console.log(title.toUpperCase());
  }
}
```

看第一段：`unsafeValue` 是 `any`，所以写一个根本不存在的 `notExists()` 编译器也不吭声，但真正运行起来就会报 `TypeError`。

看第二段：`data` 是 `unknown`，直接读 `data.title` 编译器不让。先用 `typeof` 确认它是非空对象，再确认里面有 `title` 字段，这时 `data.title` 还是个 `unknown`，所以还要再判断一次是不是字符串。

可以记成这样：**外面来的数据先用 `unknown` 接住，再用 `typeof`、`in`、`instanceof`、`Array.isArray` 或自己的类型守卫缩小范围。** 不要给业务数据随手写 `any`。另外，`catch` 到的错误默认也是 `unknown`，要先 `instanceof Error` 才能放心读 `message`。

### 5.2 类型断言 `as`：只是打包票，不是做转换

```ts
const input: unknown = "hello";
const text = input as string;
console.log(text.toUpperCase());
```

`as` 叫**类型断言（type assertion）**，相当于对编译器说：“信我，它是 `string`。”它不会在运行时把数字变字符串，也不会检查什么。如果 `input` 其实是 `42`，这一行编译能过，但运行到 `toUpperCase()` 时照样炸。

所以，报错时别顺手加 `as`。要么先写运行时判断让编译器自己放心，要么很确定是第三方库的类型声明写错了，才少量使用。

`!` 是**非空断言运算符（non-null assertion operator）**，道理差不多。`title!` 的意思是“我保证它不是 `null` 或 `undefined`”。但要是你保证错了，编译器不吭声，运行时却会出事。初学阶段最好先别用它。

### 5.3 `as const` 与 `satisfies`：留住精确信息

```ts
const filters = ["all", "active", "completed"] as const;
type TodoFilter = (typeof filters)[number]; // "all" | "active" | "completed"

type TodoPreview = {
  id: number;
  title: string;
};

const preview = {
  id: 1,
  title: "学习 TypeScript",
} as const satisfies TodoPreview;

console.log(filters[0]); // "all"
console.log(preview.title.toUpperCase());
// const badPreview = { id: 1, title: 123 } satisfies TodoPreview; // ❌ number 不能赋给 string
```

- **常量断言 `as const`** 会告诉 TypeScript：“别把值猜得太宽。”`filters` 不会变成普通的 `string[]`，而是保留成一个个具体的值，并且变成只读元组。`preview` 里的字段也保留具体的字面量类型。
- **`satisfies T`** 是检查“这个值符合 `T` 这个形状”，但它不会把值原有的精确类型丢掉。上面的 `preview` 既要满足 `TodoPreview`，又保留了 `title` 的具体值。
- 两者都只在编译时起作用，不会真的在运行时把对象冻住。

顺带说一句，`(typeof filters)[number]` 是“取出数组里每个元素的类型，再合成联合类型”，第 7.2 节会再解释 `typeof` 和索引访问。

## 6. 函数和泛型

### 6.1 参数、默认值和返回值

写函数的时候，把“我要什么，我会还你什么”写清楚，调用的人就少犯错：

```ts
function formatTodo(input: string, maxLength = 100): string | null {
  const title = input.trim();
  if (title.length === 0 || title.length > maxLength) {
    return null;
  }
  return title;
}

formatTodo("学习 TypeScript");
formatTodo("学习 TypeScript", 20);

function joinTitles(separator: string, ...titles: Array<string>): string {
  return titles.join(separator);
}

joinTitles("、", "学习", "复习");
```

- 有默认值的参数（default parameter）可以不传，`maxLength = 100` 会被推断成可选的 `number`。
- 可选参数（optional parameter）写成 `maxLength?: number`，读它的时候类型是 `number | undefined`。可选参数要放在必填参数的后面。
- `...titles: Array<string>` 是剩余参数（rest parameter）：传几个标题都可以，函数里的 `titles` 是一个字符串数组。
- 返回类型写成 `string | null`，就是在提醒调用的人：拿到结果后先看看是不是 `null`，再用里面的字符串。局部小函数的返回类型可以让编译器自己推；对外提供的函数或者逻辑复杂的函数，建议写出来。

函数本身也可以当类型用：

```ts
type TodoHandler = (title: string) => void;

const logTodo: TodoHandler = (title) => {
  console.log(title);
};
```

这里没有给 `title` 写类型，但因为它要赋给 `TodoHandler`，TypeScript 知道它一定是 `string`。这种“从上下文推出来”的情况叫**上下文类型（contextual typing）**。`void` 表示调用者不关心它返回什么。

### 6.2 异步函数与 Promise：先拿一张“取餐小票”

异步操作就是“结果要等一会儿才有”。你可以把 `Promise` 想成一张取餐小票：现在先拿着，以后凭它拿到结果。

```ts
async function loadTitles(): Promise<Array<string>> {
  return ["学习 TypeScript", "写一个小练习"];
}

async function showTitles(): Promise<void> {
  const titles = await loadTitles();
  console.log(titles.length);
}

showTitles();
```

`async` 函数一定会返回一个 `Promise`。函数里看着是直接 `return ["学习 TypeScript", ...]`，实际上外面收到的是“以后会给字符串数组”的小票。`await` 就是把小票换成真正的结果：`Promise<T>` 变成了 `T`。所以不要把它写成 `Promise<Array<Promise<string>>>`，那等于套了好几层小票。

`Promise<void>` 表示这个异步函数没有业务上的返回值，但仍然要等它做完（或者等它报错）。

### 6.3 泛型：先空着，用的时候再填

**泛型（generics）可以理解成类型里的“填空”。** 下面这个函数不管传进来什么类型的数组，它都返回第一项，类型和数组元素一样：

```ts
function first<T>(items: ReadonlyArray<T>): T | undefined {
  return items[0];
}

const firstTitle = first(["学习", "复习"]); // string | undefined
const firstNumber = first([1, 2, 3]); // number | undefined

type ApiResponse<T> = {
  data: T;
};

const response: ApiResponse<Array<string>> = { data: ["学习", "复习"] };
console.log(response.data.length);
```

这里 `T` 叫**类型参数（type parameter）**，像填空题里的那个空。真正调用 `first(["学习", "复习"])` 时，TypeScript 会自动把 `T` 推断成 `string`，不用手写 `first<string>(...)`。传给 `ApiResponse<Array<string>>` 的 `Array<string>` 叫**类型实参（type argument）**。

还可以规定这个空里能填什么，这叫**泛型约束（generic constraint）**：

```ts
function titleOf<T extends { title: string }>(item: T): string {
  return item.title;
}

titleOf({ id: 1, title: "学习 TypeScript" });

function getProperty<T, K extends keyof T>(object: T, key: K): T[K] {
  return object[key];
}

const todo = { id: 1, title: "学习 TypeScript" };
const id = getProperty(todo, "id"); // number
// getProperty(todo, "done"); // ❌ "done" 不是 todo 的键
```

- `T extends { title: string }` 读作：“传进来的类型，至少得有一个字符串类型的 `title` 字段。”
- `K extends keyof T` 读作：“`key` 只能是 `T` 的某个字段名。”返回类型 `T[K]` 会跟着你传的键变化：传 `"id"` 就得到 `number`。
- 别为了显得高级而随便泛型化。只有一个固定类型、也没有复用需要时，直接写具体类型更好读。

## 7. 工具类型与其他语法

### 7.1 从已有类型派生的工具类型

`Partial`、`Pick`、`Omit` 这类内置类型统称**工具类型（utility types）**。它们像一套“类型加工厂”：拿一个现成的类型，改掉几个字段，变成新的类型。

```ts
type Todo = {
  id: number;
  title: string;
  completed: boolean;
};

type TodoPatch = Partial<Pick<Todo, "title" | "completed">>;
const patch: TodoPatch = { completed: true };

type TodoPreview = Pick<Todo, "id" | "title">;
type TodoWithoutId = Omit<Todo, "id">;
type ReadonlyTodo = Readonly<Todo>;

const preview: TodoPreview = { id: 1, title: "学习 TypeScript" };
console.log(preview.id, patch.completed);
```

`TodoPatch` 先 `Pick` 出 `title` 和 `completed`，再用 `Partial` 把这两个字段都变成可选。所以 `patch` 只写一个 `completed: true` 就够了。其他常用工具看表：

| 写法 | 大白话 |
| --- | --- |
| `Partial<T>` | 所有字段都变成可选 |
| `Required<T>` | 所有可选字段都变成必填 |
| `Readonly<T>` | 所有字段都变成 `readonly` |
| `Pick<T, K>` | 只保留指定的字段 |
| `Omit<T, K>` | 去掉指定的字段 |
| `Record<K, V>` | 建一个对象，键是 `K`，值是 `V` |
| `NonNullable<T>` | 把 `null` 和 `undefined` 去掉 |

`Record` 特别适合“每种状态各记一个数”：

```ts
type TodoFilter = "all" | "active" | "completed";
type TodoCounts = Record<TodoFilter, number>;

const counts: TodoCounts = { all: 3, active: 2, completed: 1 };
console.log(counts.active);
```

### 7.2 `keyof` 和 `typeof`：在类型里拿字段名、拿类型

```ts
type Todo = { id: number; title: string; completed: boolean };

type TodoKey = keyof Todo; // "id" | "title" | "completed"
type TodoId = Todo["id"]; // number

const defaultFilter = "all";
type DefaultFilter = typeof defaultFilter; // "all"
```

- `keyof Todo` 是 **`keyof` 类型运算符（the `keyof` type operator）**，得到的是字段名组成的联合：`"id" | "title" | "completed"`。
- `Todo["id"]` 是**索引访问类型（indexed access type）**，得到 `id` 这个字段的类型，也就是 `number`。
- `typeof defaultFilter` 写在类型的位置上，是**类型查询（type query）**，意思是“帮我拿这个值的类型”。它和运行时写的 `typeof defaultFilter === "string"` 是两回事：后者是在判断值，前者是在取类型。

### 7.3 `class`：把数据和操作它的方法放一起

```ts
type Todo = { id: number; title: string; completed: boolean };

class TodoStore {
  private readonly items: Array<Todo> = [];

  add(todo: Todo): void {
    this.items.push(todo);
  }

  get count(): number {
    return this.items.length;
  }
}

const store = new TodoStore();
store.add({ id: 1, title: "学习 TypeScript", completed: false });
console.log(store.count);
```

这个 `TodoStore` 把待办数组藏在里面，外面只能通过 `add` 添加，通过 `count` 看数量。

- `public`、`private`、`protected`、`readonly` 可以写在字段或方法前面。`public` 是默认的，谁都能看；`private` 只能在类内部用；`protected` 连子类也能用；`readonly` 不许重新赋值。
- `implements 接口名` 让编译器检查一个类有没有满足某个接口；`abstract class` 和 `abstract` 方法用来写“不能直接 new、要子类来完成”的基类。
- TypeScript 的 `private` 主要是编译时检查，编译成 JavaScript 后并不是真正藏起来。要在运行时也真正私有，可以用 `#field` 这种写法。
- 当类里既有数据又有操作时，用 `class` 很合适。只是描述一个对象有哪些字段时，用 `type` 更轻便。

### 7.4 `enum`：给一组固定选项起名字

```ts
enum Priority {
  Low,
  Medium,
  High,
}

enum TodoStatus {
  Active = "active",
  Completed = "completed",
}

type TodoFilter = "all" | "active" | "completed";
```

数字枚举会从 `0` 开始自动往后数：`Low` 是 `0`，`Medium` 是 `1`，`High` 是 `2`。字符串枚举要自己写值，比如 `Active = "active"`。

和第一章说的一样，`enum` 是少数会生成运行时 JavaScript 代码的类型语法。如果只是“几个固定的字符串”，更推荐最后那行 `TodoFilter` 这种字面量联合：写起来更直接，收窄类型和穷尽检查也更顺手。项目里挑一种顺手的方式，统一用就好。

命名空间、装饰器、条件类型、映射类型这些主题，等用到时再查 TypeScript 手册。日常业务代码把前 6 节用熟，已经能看懂大部分了。

## 8. 模块与配置

### 8.1 `export`、`import` 和 `import type`：文件之间怎么借东西

一个文件想把自己的类型或函数给别的文件用，就要 `export`（导出）；想用别的文件的东西，就 `import`（导入）。只要文件里出现了顶层的 `import` 或 `export`，它就算一个模块。

```ts
// todo.ts
export type Todo = {
  id: number;
  title: string;
};

export function createTodo(id: number, title: string): Todo {
  return { id, title: title.trim() };
}
```

```ts
// useTodo.ts
import { createTodo } from "./todo";
import type { Todo } from "./todo";

const todo: Todo = createTodo(1, " 学习 TypeScript ");
console.log(todo.title);
```

- **具名导出（named export）** 就是 `export function ...`、`export type ...` 这种写法。一个模块可以有多个具名导出，导入时用花括号，名字要和导出时一模一样。本仓库用的是这种风格。
- **默认导出（default export）** 写成 `export default function greet(...) {}`。一个模块最多一个默认导出，导入时不加花括号，比如 `import greet from "./greet"`。两种导出别在同一个项目里随便混着用。
- **仅类型导入（type-only import）** 写成 `import type { Todo } from "./todo"`。它只借类型，编译后整行都会被删掉，不会让打包工具以为运行时还需要那个文件。同一个文件既借值又借类型时，可以分开写两行 `import`。
- 相对导入要不要写 `.js` 后缀，取决于 `moduleResolution` 配置。本仓库用 `bundler`，照现有代码不写后缀就行；如果切到 `NodeNext`，就要按 Node.js ESM 的规矩带上后缀（第 11.3 节会讲）。

文件名后缀也顺便记一下：`.ts` 是普通 TypeScript；`.tsx` 是可以写 JSX 的 TypeScript；`.d.ts` 是**声明文件（declaration file）**，只写类型、没有可执行实现，一般是库或工具生成的，业务代码里很少要自己写。

### 8.2 `tsconfig.json` 里先关心的选项

[`tsconfig.json`](../tsconfig.json) 是整个项目的“检查规则”。本仓库已经配好了，读代码时先认识这几个就够了：

| 选项 | 它管什么 |
| --- | --- |
| `strict: true` | 开严格的检查，包括“可能为 null 的值要先判断”和“参数不能偷偷变成 any” |
| `noEmit: true` | 只检查、不输出 JavaScript；本项目真正生成代码由 Next.js 来做 |
| `target` / `lib` | 决定你能用哪些 JavaScript 语法和内置类型声明。比如 `10n` 要 ES2020+ |
| `module` / `moduleResolution` | 决定模块怎么写、导入路径怎么解析。这里是 `esnext` + `bundler` |
| `jsx` | JSX 怎么编译。这里是 `react-jsx` |
| `paths` | 路径简写，比如 `@/*` 指向 `./src/*`；`@/lib/db` 就是 [`src/lib/db.ts`](../src/lib/db.ts) |
| `skipLibCheck` | 跳过第三方 `.d.ts` 文件之间的相互检查，不会关掉你自己源代码的类型检查 |

## 9. 常见报错速查

看到报错先别慌。**先找它说的两种类型：你给了什么，它想要什么。** 通常修好第一条，后面一串跟着消失的也有不少。

| 报错里的英文 | 它在说啥 | 可以怎么办 |
| --- | --- | --- |
| `Type 'string' is not assignable to type 'number'.` | 你把字符串放到了要数字的地方 | 改值或改类型；真需要转换就先转换，不要用 `as` 糊弄过去 |
| `'todo' is possibly 'undefined'.` | 这个值可能不存在，你却直接用了 | 先 `if (todo)`，或用 `?.`、`??` 给个退路 |
| `Parameter 'x' implicitly has an 'any' type.` | 参数没写类型，它自己又猜不出来 | 给参数补上类型，或让它从上下文自动获得类型 |
| `Property 'done' does not exist on type 'Todo'.` | 类型里没有 `done` 这个字段 | 看是不是拼错了；确实需要就补进类型定义 |
| `Argument of type 'number' is not assignable to parameter of type 'string'.` | 调函数时传错了参数类型 | 看函数要什么，改传进去的值，别硬转 |
| `Type 'unknown' is not assignable to type 'string'.` | `unknown` 还没检查就当成字符串用了 | 加 `typeof`、`instanceof` 或类型守卫等真正的检查 |
| `Cannot assign to 'id' because it is a read-only property.` | 你在改一个 `readonly` 字段 | 去掉 `readonly`，或按它的要求新建一个对象 |
| `Type 'X' is not assignable to type 'never'.` | 常见于 `switch` 少了分支，或泛型约束没满足 | 补全没处理的情况；看看 `assertNever` 收到的值是不是真的已经穷尽 |

如果确实是第三方库的类型声明错了，最后手段是在出错那行上面写 `// @ts-expect-error: 这里写明原因`。等以后错误消失了，TypeScript 会反过来提醒你这行注释已经多余。`@ts-ignore` 会让错误静默消失，尽量别用。

## 10. 速查与练习

### 10.1 看到符号怎么读

| 写法 | 大白话 |
| --- | --- |
| `const id: number = 1` | 明确告诉编译器：这是数字 |
| `Array<string>` / `string[]` | 一堆字符串 |
| `ReadonlyArray<T>` / `readonly T[]` | 只读的数组，不能改内容 |
| `readonly [string, number]` | 只读元组，第一格字符串、第二格数字，都不能改 |
| `T \| undefined` | 可能是 `T`，也可能没有 |
| `title?: string` | 对象上的可选字段，读的时候可能是 `undefined` |
| `A & B` | 交叉类型：两边的条件都要同时满足 |
| `value is T` | 类型守卫的返回类型：它返回 `true` 时，把 `value` 当 `T` 用 |
| `value as T` | 类型断言：只是打包票，不会在运行时转换 |
| `value satisfies T` | 检查符合 `T`，但保留更精确的类型 |
| `value as const` | 保留具体的字面量类型，并设成只读 |
| `value!` | 非空断言：只有你确定不是空时才用 |
| `Promise<T>`、`async`、`await` | 异步结果类型；`await` 用来把 `Promise<T>` 里的 `T` 取出来 |
| `keyof T`、`T[K]`、`typeof value` | 字段名的联合、某个字段的类型、值的类型（写在类型位置时） |

### 10.2 十分钟自测

1. 打开 [`src/features/todos/types.ts`](../src/features/todos/types.ts)，看看 `Todo`、`TodoFilter`、`TodoPatch`、`TodoCounts` 分别用了哪些语法。
2. 打开 [`src/features/todos/validation.ts`](../src/features/todos/validation.ts)，在 `validateTodoTitle` 里找到 `unknown` 是怎么被 `typeof` 收窄的；再看看 `isRecord` 的 `value is ...` 返回类型起了什么作用。
3. 不看资料，自己写一个函数 `parseTitle(input: unknown)`：输入不是字符串，或者去掉首尾空格后是空字符串，就返回 `{ ok: false; error: string }`；否则返回 `{ ok: true; title: string }`。调用它之后，先判断 `result.ok`，再分别读 `result.title` 或 `result.error`。

能独立做到这三件事，读和改这个项目里大多数 TypeScript 代码的基础就有了。

## 11. Node.js 语法快速入门

这一节讲 Node.js，但不是让你再学一门新语言。Node.js 只是让 JavaScript 能在浏览器外面跑的运行环境（runtime）。

示例按本仓库 `package.json` 里写的 Node.js `>=20.12.0` 来。单独的脚本示例统一用 `.mjs` 后缀，在命令行输入 `node 文件名.mjs` 就能跑。示例只用了 Node.js 自带的功能和标准 JavaScript，不需要先执行 `npm install`。

### 11.1 先分清：运行时、语言和模块

先记住三件事：

- **语言是 JavaScript。** `let`、`function`、对象、数组、`async` 这些语法，在浏览器和 Node.js 里都一样。
- **Node.js 是运行环境。** 它提供浏览器没有的能力，比如读写文件、启动 HTTP 服务器，也就是 `node:fs`、`node:http`、`process` 这些 API。Node.js 里没有 `document`、`window`、`localStorage`，因为这里没有网页；`globalThis` 是哪里都有的“全局对象”。
- **本仓库用 Node.js 做什么。** `package.json` 要求 Node.js `>=20.12.0`。`scripts/db.mjs` 是交给 Node.js 直接跑的脚本；`src/` 里的代码依赖 `@/*` 路径别名、JSX 和 Next.js 运行时，由 Next.js 编译和运行，不能直接 `node src/...`（即使新版 Node.js 如 v22.6+/v24 原生支持运行仅含可擦除类型的简单 `.ts` 文件，也不适用于依赖框架构建的 `src/` 代码）。

先跑一个最简单的脚本：

```js
// hello.mjs
const target = "Node.js";
console.log(`Hello, ${target}!`);
```

```powershell
node hello.mjs
```

屏幕上会输出 `Hello, Node.js!`。`node` 命令就是启动 Node.js 来执行这个文件。

下面几个英文词在 Node.js 资料里很常见，先混个脸熟：

| 中文 | 英文 | 大白话 |
| --- | --- | --- |
| 运行时 | runtime | 让代码跑起来的环境；Node.js 让 JavaScript 不用待在浏览器里 |
| 内置模块 | built-in module | Node.js 自带的模块，比如 `node:fs`，不用 npm 安装 |
| ES 模块 | ECMAScript modules（ESM） | 用 `import` / `export` 的现代模块写法 |
| CommonJS 模块 | CommonJS（CJS） | 用 `require` / `module.exports` 的老式模块写法 |
| 事件循环 | event loop | Node.js 安排“谁先跑、谁后跑”的调度机制 |
| 微任务 | microtask | Promise 的回调这类要先处理完的小任务 |
| 顶层 await | top-level await | 在 ESM 文件最外层直接写 `await`，不用包在函数里 |

### 11.2 JavaScript 常用语法

下面挑写 Node.js 脚本最常用的 JavaScript 写法。JavaScript 在运行时不需要写 TypeScript 那种 `: string` 类型注解。

**变量、对象和解构**

```js
// basics.mjs
const appName = "todo";
let retryCount = 0;
retryCount += 1;

const settings = {
  port: 3000,
  debug: false,
  tags: ["node", "http"],
};

const { port, debug, ...otherSettings } = settings;
const [firstTag, ...remainingTags] = settings.tags;
const nextSettings = { ...settings, port: 4000 };

console.log(appName, retryCount, port, debug);
console.log(firstTag, remainingTags.length, otherSettings.tags.length, nextSettings.port);
```

- `const` 声明的名字不能再指向别的值，`let` 可以重新赋值。注意，`const` 对象的字段、`const` 数组的内容还是能改的。
- 用大括号和 `...` 把对象里的字段“拆”出来，叫**解构（destructuring）**；把两个对象抄到一起再改一个值，用的是**展开（spread）**。数组也能用 `[first, ...rest]` 这样拿第一个和剩下的。
- 判断相等用 `===` 和 `!==`，别用 `==`：`1 == "1"` 是 `true`，因为它会偷偷转换类型；`1 === "1"` 才是 `false`。
- 基本类型有 `string`、`number`、`boolean`、`null`、`undefined`、`bigint`、`symbol`。`typeof value` 是在运行时看值是什么类型；TypeScript 类型位置上的 `typeof value` 是另一回事，前面第 7.2 节已经提过。

**函数与回调**

```js
// functions.mjs
function formatTitle(title, maxLength = 100) {
  return title.trim().slice(0, maxLength);
}

const add = (a, b) => a + b;
const total = (...numbers) => numbers.reduce((sum, n) => sum + n, 0);

console.log(formatTitle("  学习 Node.js  "));
console.log(add(2, 3), total(1, 2, 3));
```

- `function` 用来声明普通函数；`(a, b) => a + b` 是箭头函数。默认参数、剩余参数在 JavaScript 里也有，而且不用写返回类型。
- 把函数传给别人，让它在合适的时候调用，这个函数就叫**回调（callback）**。传到 `.map()` 里的就是回调。箭头函数没有自己的 `this`，当回调时不用担心 `this` 指错。
- `console.log` 可以一次打印多个东西，用逗号隔开就行。

**数组、对象和循环**

```js
// arrays.mjs
const todos = [
  { id: 1, title: "学习 Node.js", completed: false },
  { id: 2, title: "写一个脚本", completed: true },
];

for (const todo of todos) {
  console.log(todo.id, todo.title);
}

const activeTitles = todos
  .filter((todo) => !todo.completed)
  .map((todo) => todo.title);

const todoKeys = Object.keys(todos[0]);
console.log(activeTitles, todoKeys);
```

- `for...of` 用来一个个取数组、字符串、`Set`、`Map` 里的元素。要拿普通对象的字段名，用 `Object.keys`；取值用 `Object.values`；同时拿键和值用 `Object.entries`。不要用 `for...in` 来遍历对象数据。
- `.filter()` 是筛选，留下返回 `true` 的元素；`.map()` 是把每个元素变成另一个东西。这两个都会得到一个新数组，原数组不变。`.forEach()` 只是逐个执行，不返回新数组。
- `JSON.stringify(value)` 把值变成 JSON 字符串；`JSON.parse(text)` 反过来把字符串变回值。字符串格式不对会抛出 `SyntaxError`，解析出来的数据也仍然要在运行时检查。
- `config.server?.port ?? 3000` 这里用了**可选链（optional chaining）**和**空值合并（nullish coalescing）**：`config.server` 不存在时不崩，`port` 是 `null` 或 `undefined` 时才用 `3000`。这两个在 Node.js 里同样能用。

### 11.3 模块：ESM 和 CommonJS

Node.js 的文件之间可以互相“借”东西。有两种规矩：新的叫 ESM，老的叫 CommonJS。新写的独立脚本优先用 ESM。

**ESM：用 `import` 和 `export`**

```js
// todo.mjs
export const MAX_TITLE_LENGTH = 100;

export function createTodo(title) {
  return { title: title.trim(), completed: false };
}

export default function formatTodo(todo) {
  return todo.completed ? `已完成：${todo.title}` : todo.title;
}
```

```js
// main.mjs
import formatTodo, { createTodo, MAX_TITLE_LENGTH } from "./todo.mjs";

const todo = createTodo("学习 Node.js");
console.log(todo.title, MAX_TITLE_LENGTH, formatTodo(todo));
```

- `.mjs` 永远按 ESM 解析；`.cjs` 永远按 CommonJS 解析；`.js` 就要看最近的 `package.json` 里的 `"type"` 字段：写了 `"module"` 就是 ESM，没写就默认 CommonJS。本仓库没有设置 `"type"`，所以脚本用 `.mjs` 明确表示“这是 ESM”；`src/` 里的 TypeScript 由 Next.js 那套构建工具处理，不归这里的规则管。
- 花括号 `{ createTodo, MAX_TITLE_LENGTH }` 是**具名导入（named import）**：导出时叫什么，导入时就得叫什么。不带花括号的 `formatTodo` 是**默认导入（default import）**：每个模块最多有一个默认导出，导入时名字可以自己取。
- 在 Node.js 的 ESM 里，导入相对路径**必须写完整文件名和后缀**，像 `"./todo.mjs"`。不能像 TypeScript 的 `bundler` 模式那样省成 `"./todo"`，两边的规矩不一样。
- `import` 进来的名字是只读的，不能重新给它赋值。ESM 文件的最外层也可以直接用 `await`，不用套进 `async` 函数里，这就是**顶层 await**。

**CommonJS：用 `require` 和 `module.exports`**

```js
// todo.cjs
function createTodo(title) {
  return { title: title.trim(), completed: false };
}

module.exports = { createTodo };
```

```js
// main.cjs
const { createTodo } = require("./todo.cjs");

console.log(createTodo("学习 CommonJS").title);
```

- `require("./todo.cjs")` 会同步把目标文件里的 `module.exports` 拿过来。上面导出的对象里有个 `createTodo`，所以可以用 `{ createTodo }` 解构出来。同一个模块第一次加载后会被缓存，下次再 `require` 直接拿缓存结果。
- 不要在同一个文件里混用 `import` / `export` 和 `require` / `module.exports`，挑一种写到底。
- CommonJS 自带 `__dirname`、`__filename` 和 `require` 这些现成的东西；ESM 里没有，要用 `import.meta.dirname`、`import.meta.url` 和 `import`。

### 11.4 `process`、路径和文件

**命令行参数与环境变量**

`process` 是 Node.js 提供的全局对象，可以理解为“当前这个 Node.js 进程的信息和开关”。拿命令行参数、读环境变量都靠它。

```js
// args.mjs
const args = process.argv.slice(2);
const name = args[0] ?? "world";
const port = Number(process.env.PORT ?? "3000");

console.log(`Hello, ${name}`);
console.log(`PORT=${port}`);
```

运行 `node args.mjs Ada`，会输出 `Hello, Ada`；没设置 `PORT` 时，输出 `PORT=3000`。

- `process.argv` 是一个字符串数组，前两项分别是 Node.js 程序本身的路径和脚本路径，所以真正的参数从下标 2 开始。`slice(2)` 就是“从第 3 个开始全拿走”。
- `process.env.PORT` 读的是环境变量。它的值要么是字符串，要么是 `undefined`，需要数字就自己用 `Number()` 转，转完再检查有没有变成 `NaN`。在 PowerShell 里可以临时这样设：`$env:PORT = "4000"; node args.mjs`。
- `process.cwd()` 是“你现在在哪个目录运行命令”，不一定等于脚本文件所在目录。
- 脚本要表示“我失败了”，设 `process.exitCode = 1` 就好。不要一上来就调 `process.exit()`，它可能把还没写完的异步操作直接掐断。

**路径**

```js
// paths.mjs
import path from "node:path";

console.log(import.meta.dirname);
console.log(path.join(import.meta.dirname, "data", "todos.json"));
console.log(path.basename("/tmp/data/todos.json"));
console.log(path.extname("/tmp/data/todos.json"));
```

- 导入 Node.js 自带模块时，建议加 `node:` 前缀，比如 `node:path`、`node:fs/promises`。它们随 Node.js 提供，不用装。
- `path.join()` 把几段路径拼起来，并整理掉多余的分隔符；`path.resolve()` 会把它变成从根目录开始的绝对路径；`path.basename()` 拿文件名，`path.extname()` 拿后缀。
- ESM 里用 `import.meta.dirname` 就能拿到“当前脚本所在的文件夹”（Node.js 20.11+ 支持，本仓库要求的 `>=20.12.0` 没问题）。CommonJS 里对应的是 `__dirname`。
- 给 `fs` 传相对路径时，它是相对于 `process.cwd()` 找的，不是相对于脚本所在目录。想读“这个脚本旁边”的文件，就用 `path.join(import.meta.dirname, ...)` 拼出完整路径最稳妥。

**文件读写与异常**

```js
// files.mjs
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const dataDir = path.join(import.meta.dirname, "tmp");
const dataFile = path.join(dataDir, "todos.json");

await mkdir(dataDir, { recursive: true });
await writeFile(
  dataFile,
  JSON.stringify([{ title: "学习 Node.js", completed: false }], null, 2),
  "utf8",
);

const text = await readFile(dataFile, "utf8");
const todos = JSON.parse(text);
console.log(todos.length, todos[0].title);
```

运行之后，脚本旁边会多出一个 `tmp/todos.json`，并输出 `1 学习 Node.js`。学完可以把 `tmp` 文件夹删掉。

- `node:fs/promises` 里的函数会返回 Promise，所以可以 `await`。`.mjs` 文件最外层可以直接用 `await`；放在 `async` 函数里也一样。`mkdir(..., { recursive: true })` 的意思是“不存在就一层层建出来，已经存在也别报错”。
- `writeFile()` 会新建文件或覆盖原有内容。`readFile()` 传了 `"utf8"` 就得到文本字符串；不传编码得到的是 `Buffer`，也就是原始的字节，可以用 `buffer.toString("utf8")` 转成文本。
- 这些带 Promise 的异步读写不会让整个 Node.js 停在那里干等；`readFileSync()` 这类同步写法会阻塞后面的代码。服务端代码里尽量用异步版本。
- `JSON.parse()` 碰到坏 JSON 会抛异常。读写外部数据时，用 `try/catch` 兜一下：

```js
// read-error.mjs
import { readFile } from "node:fs/promises";

try {
  const text = await readFile("missing.txt", "utf8");
  console.log(text);
} catch (error) {
  if (error instanceof Error) {
    console.error(error.message);
  }
}
```

`missing.txt` 不存在时，`await` 会抛出错误，然后被 `catch` 接住。抛出来的东西不一定是 `Error` 对象，所以先判断 `instanceof Error` 再读 `message` 更稳。

### 11.5 Promise、async/await 与事件循环

前面见过 `Promise`，这里补全一点。还是用“取餐小票”这个比方：`Promise` 代表一个现在还没好、以后才会有的结果。`async` 函数会自动给你一张小票，`await` 就是拿小票去取结果。

```js
// async.mjs
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log("开始");
  await delay(100);
  console.log("100 ms 后");
  return "完成";
}

main()
  .then((message) => console.log(message))
  .catch((error) => console.error("失败：", error));
```

- `delay` 返回一个 Promise，`setTimeout` 到点后调用 `resolve`，这张小票就“兑现”了。
- `async` 函数一定返回 Promise，哪怕你只是写了个普通 `return "完成"`。在 `async` 函数里面用 `await`，等 Promise 有结果了再继续往下走；外面仍然可以用 `.then(...)` 接结果，用 `.catch(...)` 接错误。
- 在 `async` 函数里，更习惯这样抓错：`try { await ... } catch (error) { ... }`。函数里同步抛出的错误也会变成失败的小票。
- `await` 只是暂停当前这个函数，整个 Node.js 并没有停住，它还会去处理别的活。
- 想同时启动好几个异步任务，用 `await Promise.all([loadA(), loadB()])`，等它们全都完成；在循环里一个个 `await` 则是排队执行，前一个不完后一个不动。
- Node.js 18+ 自带全局 `fetch`，用法和浏览器里差不多。注意：网速断了、连不上，Promise 会失败；但服务器返回 404 或 500 时 `fetch` 不会自动报错。要自己检查 `response.ok`，再按需调用 `response.json()` 或 `response.text()`。

再看一个执行顺序的题目：

```js
// order.mjs
console.log("1: 同步");

setTimeout(() => console.log("4: timer"), 0);
Promise.resolve().then(() => console.log("3: microtask"));

console.log("2: 同步");
```

跑出来是：

```text
1: 同步
2: 同步
3: microtask
4: timer
```

为什么不是按代码从上到下？因为 JavaScript 一次只做一件事。先把当前的同步代码一口气跑完，所以先打印 1、2。接着处理**微任务（microtask）**，比如 Promise 的 `.then` 回调、`await` 后面的代码，于是打印 3。然后才轮到定时器、网络、文件这些**事件循环（event loop）**安排的任务，所以最后打印 4。`setTimeout(..., 0)` 也不是“立刻就在下一行执行”，只是“尽快排个队”。

也正因为 JavaScript 一次只能做一件事，在请求处理函数里写很重的同步计算，或者用 `readFileSync()` 读大文件，会把后面排队的请求都卡住。这种活尽量交给异步版本。

### 11.6 一个最小 HTTP 服务

服务器其实就像一个前台：浏览器发来请求，它看一眼“你要哪个地址”，然后给回应。用 Node.js 自带的 `node:http` 就能写一个最小版本。

```js
// server.mjs
import http from "node:http";

const server = http.createServer((request, response) => {
  if (request.method === "GET" && request.url === "/api/hello") {
    response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({ message: "你好，Node.js" }));
    return;
  }

  response.writeHead(404, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify({ error: "Not Found" }));
});

server.listen(3100, "127.0.0.1", () => {
  console.log("http://127.0.0.1:3100/api/hello");
});
```

`http.createServer(callback)` 会在每来一个请求时调用一次 `callback`。这个例子里：

- 如果请求是 `GET /api/hello`，就返回 200 和一段 JSON，里面写着 `message`。
- 其他请求一律返回 404 和 `{ "error": "Not Found" }`。
- `response.writeHead(状态码, 响应头)` 先写状态和头，`response.end(内容)` 再结束并发出内容。**这一步不能忘**，否则浏览器会一直等。
- 这里只做最简单的字符串比较。带查询字符串的 `/api/hello?x=1` 会被当成不认识，因为 `request.url` 是整个地址。真实项目会用路由库或框架来处理这些事。

示例特意监听 `3100`，避开 Next.js 常用的 `3000`。如果 3100 也被占了，就换一个没用过的端口，`listen`、日志和请求地址要一起改。先开一个终端运行：

```powershell
node server.mjs
```

再在另一个 PowerShell 窗口里请求：

```powershell
Invoke-RestMethod http://127.0.0.1:3100/api/hello
```

你会得到一个带 `message` 的对象。回到运行服务器的窗口，按 `Ctrl+C` 停止。

另外，`request` 是可以一点点读的流，Node.js 不会自动把请求里的 JSON 解析成对象。真要用原生 `node:http` 接 JSON 请求体，得自己收集数据、限制大小、检查格式。这就是实际项目要用框架的原因之一。本项目的接口由 Next.js 的路由处理，上面这段只是为了让你知道最底层大概长什么样。

### 11.7 速查、自测和本仓库入口

| 想做的事 | Node.js 里怎么写 |
| --- | --- |
| 运行 ESM / CommonJS 脚本 | `node hello.mjs` / `node main.cjs` |
| 读取命令行参数 | `process.argv.slice(2)` |
| 读取环境变量 | `process.env.PORT`（字符串或 `undefined`） |
| 当前工作目录 / 脚本所在目录 | `process.cwd()` / `import.meta.dirname`（ESM）或 `__dirname`（CJS） |
| ESM 导出和导入 | `export function f() {}`，然后 `import { f } from "./other.mjs"` |
| CommonJS 导出和导入 | `module.exports = { f }`，然后 `const { f } = require("./other.cjs")` |
| 拼出脚本旁边的文件路径 | `path.join(import.meta.dirname, "data", "todos.json")` |
| 异步读写文件 | 从 `node:fs/promises` 导入 `readFile`、`writeFile`，然后 `await` |
| 等一会儿再继续 | `await new Promise((resolve) => setTimeout(resolve, ms))` |
| 同时等好几个异步任务 | `await Promise.all([loadA(), loadB()])` |
| 解析 / 生成 JSON | `JSON.parse(text)` / `JSON.stringify(value)` |

**动手自测**

1. 写一个 `greet.mjs`：从 `process.argv[2]` 读名字，没传就用 `"world"`，打印 `Hello, 名字!`。
2. 用 `node:fs/promises` 在脚本旁边的 `tmp/` 里写一个待办数组，再读出来用 `JSON.parse` 解析。然后故意把 JSON 改坏，确认 `catch` 能接住 `SyntaxError`。
3. 给 `server.mjs` 加一个 `GET /api/todos`，返回一个待办数组；确认它返回 200 和正确的内容，访问不存在的路径仍然返回 404。

**接着读本仓库的代码**

- [`scripts/db.mjs`](../scripts/db.mjs) 是 Node.js 直接执行的 ESM 脚本。开头的 `import { ... } from "node:..."` 导入的是内置模块，外部的 `pg` 这类包来自 `node_modules`；它也会读取命令行参数和 `.env.local`。可以对照 [Node.js 学习指南](./nodejs-learning-guide.md) 里的路径一起读，把上面的语法和真实代码对上号。
- 本项目的页面和接口都在 `src/` 里，用 TypeScript 写，再由 Next.js 运行。这和直接执行一个 `.mjs` 脚本不是一回事。服务端业务代码的完整拆解可以看 [Node.js 学习指南](./nodejs-learning-guide.md)。
