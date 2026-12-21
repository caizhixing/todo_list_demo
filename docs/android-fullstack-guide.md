# 从 Kotlin/Android 到全栈：Todo Local 代码导读

> **读者**：有 8 年 Android 开发经验的工程师。Kotlin、协程、Retrofit、Room、Compose、Gradle 和常见分层架构默认你已经熟悉，本文不从头讲语法，而是用这些已知模型去对照本项目用到的 JavaScript、TypeScript、React、Next.js、HTTP、JSON 和 SQL。
>
> **术语写法**：首次出现的非移动端概念保留原技术名称，写成「中文名（English term）」，后面用破折号接一句白话注释。例如：**水合（hydration）**——浏览器给服务器预先返回的 HTML 接上交互能力，让页面从“能看”变成“能点”的过程。
>
> **类比只负责建立第一印象**，不表示两套机制完全等价；关键差异会在对应小节单独说明。
>
> **代码块说明**：为了突出当前话题，部分示例是真实源码的节选，省略了 `import` 或外围函数；每块附近都注明了出处，完整上下文以源文件为准。

**项目坐标**：Next.js 16.5.1、React 19.3.1、TypeScript 5、Node.js ≥ 20.12、PostgreSQL，数据访问使用 `pg` 驱动，没有 ORM。阅读目标不是背 API，而是能沿着源码回答三个问题：

1. 一次点击从哪个组件出发，经过了哪些 HTTP 请求和 SQL，状态在哪里被更新？
2. 哪些代码运行在浏览器，哪些运行在 Node.js，哪些运行在 PostgreSQL？
3. 哪些约束只在编译期存在，哪些必须在运行时或数据库层重新校验？

## 目录

- [先看全貌：运行边界与 Android 对照](#preview)
- [第一遍阅读路线：先跑通，再沿一条链读](#first-pass)
- [第 1 章　JavaScript：从 Kotlin/JVM 迁移时需要切换的直觉](#chapter-1)
- [第 2 章　TypeScript：静态类型层，以及它在运行时为何消失](#chapter-2)
- [第 3 章　React：函数组件、状态与重渲染](#chapter-3)
- [第 4 章　Next.js：文件路由、服务器组件与 Route Handler](#chapter-4)
- [第 5 章　HTTP、JSON、SQL：请求如何穿过边界](#chapter-5)
- [第 6 章　把链路串起来：启动命令、一次新增的完整调用栈与自测](#chapter-6)
- [附录　术语速查：中文 / English / 白话注释](#glossary)

<a id="preview"></a>
## 先看全貌：运行边界与 Android 对照

本项目是一个 TypeScript 全栈应用，但“全栈”不意味着只有一个进程或一种运行环境。它至少有四个执行位置：

```text
浏览器（Browser）
  TodoComposer.tsx → TodoApp.tsx → todoApi.ts
  React 客户端组件持有交互状态，fetch 发 HTTP 请求
             │
             │  HTTP POST /api/todos，正文是 JSON
             ▼
Node.js 进程（Next.js Route Handler）
  src/app/api/todos/route.ts → validation.ts → todoRepository.ts → pg Pool
             │
             │  SQL INSERT ... RETURNING
             ▼
PostgreSQL（本机数据库服务）
  todos 表
             │
             ▼
查询结果 → Repository 映射成 Todo → Route Handler 返回 JSON
          → TodoApp setTodos → React 重渲染
```

| 你已有的概念 | 本项目里的对应物 | 关键差异（白话注释） |
| --- | --- | --- |
| Kotlin/Java 类型与 JVM | TypeScript + JavaScript + Node.js | TypeScript 只在编译期检查，编译后的 JavaScript 没有类型；Node.js 是 JS 运行时，不是 JVM。 |
| Jetpack Compose | React 19 | 都是声明式 UI、状态驱动重渲染；但 React 没有编译器插件或 Modifier 体系，每次更新是重新执行组件函数并做树对比。 |
| ViewModel + StateFlow | 组件内 `useState` | 本项目没有 ViewModel、Flow、Repository 接口，也没有 DI 容器；共享状态只提升到父组件 `TodoApp`。 |
| Retrofit | `todoApi.ts` 里的 `fetch` 封装 | 本质上都是“发 HTTP、拿响应、解析 JSON”，但 `fetch` 对 4xx/5xx 不抛异常，解析结果也没有运行时类型。 |
| Room / DAO | `todoRepository.ts` + `pg` | 手写 SQL 而不是注解生成代码；参数用 `$1` 占位，行对象要手动映射成 camelCase 和 ISO 字符串。 |
| Gradle / 依赖管理 | npm + `package.json` | `npm` 是包管理器，`scripts` 是任务别名；`node_modules` 类似本地依赖缓存。 |
| Manifest + Activity 导航 | App Router 文件路由 | URL 直接映射到 `src/app` 下的目录；`page.tsx` 是页面，`route.ts` 是 HTTP 接口。 |
| `suspend` / `Dispatchers.IO` | `async` / `await` / Promise | `await` 同样挂起当前异步函数而不阻塞线程，但 Promise 不是协程：没有 Job、结构化并发和默认取消，异步单元可以在不可控的时机被调度。 |

<a id="first-pass"></a>
## 第一遍阅读路线：先跑通，再沿一条链读

这份文档按知识门类组织，适合查阅，不适合当作从第一页读到最后一页的教材。第一次接触这个项目时，建议按下面的顺序走：每步只解决一个问题，暂时看不懂的细节先放过。

1. **先认识全局。** 读完上面的“先看全貌”即可，记住四个执行位置：React 客户端 → `fetch` → Next.js Route Handler → PostgreSQL。此时不需要知道每个文件的细节。
2. **先跑起来。** 按 §6.1 的命令启动项目，然后在页面上新增、勾选、删除一条待办。这一步只求会用，不读原理。
3. **拿“新建待办”当主线。** 跟着 §6.2 的十个步骤走一遍，第一遍只要求记住这条大致流向：

   ```text
   表单提交 → handleSubmit → handleCreate → createTodoRequest → POST /api/todos
           → validation → todoRepository → PostgreSQL → JSON 响应 → setTodos → 重渲染
   ```

   每一步用到哪个文件、为什么这时要 `await`、数据在哪一层变成什么形状，等后面查语法时再回来补。

4. **卡在哪段，就查哪段。**

   | 卡住的内容 | 先看 |
   | --- | --- |
   | 变量、函数、解构 / 展开、数组的 `filter` / `map` / `reduce`、`import` / `export` | §1.2、§1.4–§1.6 |
   | Promise、`async` / `await`、事件循环 | §1.7 |
   | `type`、联合类型、`unknown`、类型收窄 | §2.2、§2.3、§2.5 |
   | `useState`、props、事件、不可变更新与列表渲染 | §3.2–§3.5 |
   | 服务器组件 / 客户端组件、`"use client"` | §4.2 |
   | `fetch`、`response.ok`、状态码、JSON、SQL | §5.1–§5.4 |

   只读当前问题相关的那几段，不用把整章从头看到尾。

5. **马上做小改动。** 可以按这个顺序：先改一句界面文案，再调整一个标题长度校验（前后端校验和数据库约束要一起看），最后加一个只在浏览器里生效的标题关键词筛选。每改一处，就回读相关小节；改坏了先看 §6.5 的故障定位表。
6. **第一遍可以略过。** §1.9 历史背景、§2.4 泛型与工具类型的细节、§2.7 `tsconfig`、§4.5 错误边界、§5.4 连接池细节都可以等第二轮再读。§1.3 的 `==` 转换表也不用背，先记住结论：比较用 `===` / `!==`，空值兜底用 `??`，`0` / `false` 是有效值时不要用 `||`。
7. **用这条标准检验。** 合上文档，能用自己的话说清“点下添加按钮后，数据从哪儿出发、经过哪儿、最后怎么变成屏幕上的新一行”。说不清的那一段，就是下一步要读的地方。

第二遍再补 React 的重渲染、TypeScript 类型和 SQL；其余章节始终可以当参考书按需回查。

<a id="chapter-1"></a>
## 第 1 章　JavaScript：从 Kotlin/JVM 迁移时需要切换的直觉

JavaScript 的变量、循环、类和函数对 Android 开发者不是新东西；真正需要切换的直觉主要有三类：**动态类型**、**两种空值**和**单线程事件循环**。项目里的 `.ts`、`.tsx` 最终都转成 JavaScript 执行。

### 1.1 运行环境：浏览器、Node.js 和 npm

- **JavaScript（JS，JavaScript）**——浏览器和 Node.js 实际执行的语言；TypeScript 是它的超集，经过构建后去掉类型就是 JS。
- **运行时（runtime，运行环境）**——负责真正执行代码并暴露平台 API 的环境。浏览器的运行时给的是 DOM、`window`、`fetch`；Node.js 给的是文件系统、进程、网络端口等。
- **Node.js**——让 JavaScript 脱离浏览器运行的运行时。本项目的 Next.js 服务器端（`next dev`）运行在 Node.js 上，数据库初始化脚本 `scripts/db.mjs` 也由 Node.js 执行。
- **npm（Node Package Manager）**——Node 生态的包管理器，负责安装依赖和执行 `package.json` 里的脚本。可以把它同时理解成“Maven 式依赖管理 + Gradle task 的一个轻量替代品”。

浏览器和 Node.js 都能跑 JS，但 API 不一样：浏览器里的组件不能直接读磁盘、连 PostgreSQL；服务器端的 Route Handler 也没有 DOM。项目把“读数据库”放在 `src/lib/db.ts`、`todoRepository.ts` 和 Route Handler 里，把点击、输入、`useState` 放在带 `"use client"` 的组件里，原因就是运行边界不同。

### 1.2 变量、类型和函数：与 Kotlin 对照

| JavaScript / TypeScript | 对应的 Kotlin 直觉 | 备注 |
| --- | --- | --- |
| `const name = "Todo Local"` | `val name = "Todo Local"` | 只保证**绑定**不能重新赋值，不会把对象内部冻住。`const todo = {...}` 后仍能修改 `todo.title`（虽然 React 里不应这么做）。 |
| `let remaining = 3` | `var remaining = 3` | 块级作用域，可重新赋值。 |
| `number` | `Int` / `Long` / `Double` 合并成一个 | 统一是 IEEE 754 双精度浮点；所以 ID 要检查 `Number.isSafeInteger`。 |
| 不存在 `Integer` / `Long` 类型 | `Int` / `Long` 有取值范围 | JS 的整数安全范围是 ±(2^53−1)。数据库主键使用 `INTEGER`，项目还用正则限制 URL 里的 id。 |
| `===` | `==` | 用严格相等，不做隐式类型转换；`==` 的隐式转换规则通常不是你想要的东西。 |
| `function` / `=>` | 顶层函数 / lambda | 箭头函数没有自己的 `this` 和 `arguments`，本项目几乎不用 `class` 和 `this`。 |

JavaScript 是动态类型语言：变量本身不携带类型，运行时才看值是什么。下面的普通函数可以接收任何输入，TypeScript 才是把它约束住的那层注解：

```js
function cleanTitle(input) {
  return input.trim();
}
```

如果传入数字，代码会在运行时抛错；加上 TypeScript 的 `input: string` 后，调用方传数字会在编译期报错。但若输入来自 HTTP JSON，编译期类型无法证明运行时值真的符合声明——这就是第 2 章“运行时校验”的由来。

同一段逻辑写成箭头函数时，`=>` 右侧是表达式就自动成为返回值；写成 `{ }` 代码块则要自己 `return`：

```js
const double = (n) => n * 2;
const greet = (name) => {
  return `你好，${name}`;
};

double(4);     // 8
greet("小明"); // "你好，小明"
```

**相等运算符：`===`、`!==`、`==`、`!=` 到底比什么**

四个写法只对应两套比较：`===` / `!==` 是**严格相等比较**，`==` / `!=` 是**宽松相等比较**；`!==` 是 `===` 的取反，`!=` 是 `==` 的取反。比较的都是两个表达式求值后的**运行时值**——TypeScript 的注解不参与运行时比较。

- **`===`（严格相等）**——不做类型转换。两边运行时类型不同就直接 `false`；类型相同时再比值。
- **`!==`（严格不等）**——等价于 `!(a === b)`。所以 `1 !== "1"` 是 `true`：类型不同，严格比较直接判不等。
- **`==`（宽松相等）**——类型不同时先按规则做隐式转换，再比较。
- **`!=`（宽松不等）**——等价于 `!(a == b)`。

| 表达式 | 结果 | 原因 |
| --- | --- | --- |
| `1 === "1"` | `false` | 类型不同，严格比较不做转换 |
| `1 == "1"` | `true` | 字符串 `"1"` 转成数字 `1` |
| `0 == false` | `true` | `false` 转成数字 `0` |
| `0 == ""` | `true` | 空字符串转成数字 `0` |
| `[] == false` | `true` | 数组先转成 `""` 再转成 `0`，`false` 也转成 `0` |
| `null == undefined` | `true` | 规范规定的特殊规则 |
| `null == 0` | `false` | `null` 只和 `undefined` 宽松相等 |
| `NaN === NaN` | `false` | `NaN` 不等于自身 |
| `{} === {}` | `false` | 对象比较引用，这是两个不同对象 |
| `0 == "5"` | `false` | 字符串 `"5"` 转成数字 `5`，`0 == 5` 为假 |
| `0 == "0"` | `true` | 字符串 `"0"` 转成数字 `0` |
| `0 == "  "` | `true` | 只有空白的字符串转成数字 `0` |
| `0 != "5"` | `true` | `!=` 是 `==` 的取反 |
| `"" == "0"` | `false` | 两边都是 string，不转数字，按内容比较 |
| `0 == null` | `false` | `null` 只和 `undefined` 宽松相等 |

`===` 在类型相同时的比较规则：

- number：数值相等；`NaN === NaN` 为 `false`，`+0 === -0` 为 `true`；
- string：内容完全一致；
- boolean、null、undefined：同值即相等；
- 对象 / 数组 / 函数：必须是同一个引用；`const a = {}; a === a` 才是 `true`。

`==` 的隐式转换可以记成下面几条（简化版，够覆盖日常代码）：

1. 两边类型相同 → 和 `===` 一样比较。
2. `null` / `undefined`：二者互相宽松相等，和其他任何值都不相等。
3. 数字和字符串 → 字符串转成数字。
4. 有一边是布尔值 → 布尔值转成数字（`true` → 1，`false` → 0）。
5. 对象和原始值 → 对象先转成原始值（可能调用 `toString()` / `valueOf()`），再继续比较。
6. 仍没有规则可用 → `false`。

所以 `==` 的结果不只看字面值，还要看两边类型；对象甚至可以通过 `valueOf` / `toString` 改变比较结果。日常代码统一用 `===` / `!==`。常见的唯一例外是 `value == null`：它同时判断 `null` 和 `undefined`，是一种约定俗成的简写；但本项目没有依赖这个写法，团队里要用必须事先约定。

TypeScript 不会改变这些运行时规则：`==` 编译后仍是 `==`，`===` 编译后仍是 `===`。TS 只能在编译期对明显不可能的比较给提示（例如两个类型没有重叠），无法替你禁止 `==`；是否禁用要靠 ESLint 等工具的 `eqeqeq` 规则。要区分 `NaN` 或 `+0` / `-0` 时，用 `Object.is(a, b)`。

**为什么空字符串能转换成 0？“优先级”又是什么？**

`Number("")` 为 `0` 是 JavaScript 的数字转换规则：字符串先去掉首尾空白，空字符串（包括只剩空白的字符串）按 0 处理；看起来像数字的字符串按数值解析，解析失败得到 `NaN`。因此 `Number("") === 0`、`Number("  ") === 0`、`Number("5") === 5`，而 `Number("5px")` 是 `NaN`。

`==` 在 number 和 string 之间比较时，永远是**字符串转数字**，与谁写在左边无关。`"" == 0` 和 `0 == ""` 都是 `0 == 0` → `true`；不要理解成“把 0 转成字符串 `"0"` 再和 `""` 比较”，那样会算出错误的 `false`。可手算：`0 == "5"` → `0 == 5` → `false`；`0 == "0"` → `0 == 0` → `true`。

`==` 也没有“number 优先级最高”这回事：不是只要碰到 number，对方就都变成 number，而是按类型分情况转换、转换后继续套规则——number 和 string 时把 string 转成 number；number 和 boolean 时把 boolean 转成 number（`true` → 1，`false` → 0）；对象和原始值比较时先把对象转成原始值（通常 `toString()` 得到字符串）；number 和 `null` / `undefined` 比较时直接不相等（`0 == null` 为 `false`）。所以 `true == "1"` → `1 == "1"` → `1 == 1` → `true`，而 `true == "true"` → `1 == "true"` → `1 == NaN` → `false`；`[] == 0` → `"" == 0` → `0 == 0` → `true`。number 与 bigint 比较时按数值比（`1 == 1n` 为 `true`）。

### 1.3 两种空值、假值与空值处理

- **`undefined`**——“没有这个值 / 没有传这个属性 / 函数没有返回值”时的默认空值，类似 Kotlin 中还没赋值的 `lateinit` 或缺失字段，但它是合法值而不是异常状态。
- **`null`**——显式表示“这里故意为空”；本项目中 `findTodoById` 找不到行时返回 `null`，`useState<string | null>(null)` 的报错文案也是 `null`。

`undefined` 和 `null` 都是假值（见下文），访问属性都会抛 `TypeError`。常用的两个运算符：

- **可选链（optional chaining，`?.`）**——左边是 `null` 或 `undefined` 就停止并返回 `undefined`，不再访问后面的属性或调用方法。例如 `inputRef.current?.focus()` 与 Kotlin 的 `?.` 近似。
- **空值合并（nullish coalescing，`??`）**——只有左侧是 `null` / `undefined` 时才取右侧；`0`、`""`、`false` 都是有效值，不会被替换。它和 `||` 的差别见下文。

**假值（falsy values）**——JavaScript 的 `if`、`while`、三元表达式、`!`、`&&`、`||` 不要求条件是 `Boolean`，而是先按固定规则把任意值转成布尔值再判断。转成 `false` 的值叫假值，转成 `true` 的叫真值（truthy values）。Kotlin 的 `if (count)` 括号里必须是 `Boolean`，`Int` 直接编译不过，所以 Android 开发者通常没有“数字也能当条件”的直觉。

日常会遇到的假值只有下面这些（`-0`、`0n` 是数字 0 的另外两种写法）：

| 假值 | 常见来源 |
| --- | --- |
| `false` | 布尔假 |
| `0`、`-0` | 数字零 |
| `0n` | BigInt 零（大整数的写法） |
| `""` | 空字符串 |
| `null` | 显式空值 |
| `undefined` | 缺失的值 |
| `NaN` | 数字运算失败，例如 `Number("abc")` |

**除了表里的值，其余全是真值**，包括看起来很“空”的 `"0"`、`"false"`、`" "`（一个空格），以及 `[]`、`{}`、`-1`。它们放进 `if` 都会走 `true` 分支。所以“假值”不等于“空”或“没有值”，只表示“转成布尔后是 `false`”。需要显式转换时可以写 `Boolean(x)`（或 `!!x`），但业务代码里更推荐直接把比较条件写清楚。

真正容易出错的是：`0`、`""`、`false` 本身常常是合法的业务值，`if (x)` 却会把它们和 `null`、`undefined` 归成同一类。看这个例子：

```js
function describeCount(count) {
  if (count) {
    return `共 ${count} 项`;
  }
  return "数量未知";
}

describeCount(3);     // "共 3 项"
describeCount(0);     // "数量未知"  ← 0 是假值，走进了最后一行
describeCount(null);  // "数量未知"
```

`count = 0` 时本该显示“共 0 项”，但 `0` 是假值，`if (count)` 把它当成了“没有数量”。想表达“有没有传数量”，就把判断写清楚：

```js
function describeCount(count) {
  if (count !== undefined && count !== null) {
    return `共 ${count} 项`;
  }
  return "数量未知";
}

describeCount(0);    // "共 0 项"
describeCount(null); // "数量未知"
```

TypeScript 也拦不住这个笔误：`count: number | null` 的类型声明完全合法，`if (count)` 照样编译通过，`0` 是在运行时才悄悄走进 `else` 的。项目里就有避开假值判断的例子：`todoRepository.ts` 的修改待办代码写的是 `if (patch.completed !== undefined)`，而不是 `if (patch.completed)`——用户把待办改回“未完成”时传的是 `completed: false`，用真假判断就会跳过这次更新。

**追问：为什么只判断 `patch.completed !== undefined`，不需要再判断 `null`？**

因为 `updateTodo` 收到的是已经过校验的 `TodoPatch`，不是原始 JSON。它定义在 `src/features/todos/types.ts:36-39`：

```ts
export type TodoPatch = {
  title?: string;
  completed?: boolean;
};
```

`completed?: boolean` 是可选属性，含义是“字段可以不存在（`undefined`）；存在时必须是 `boolean`”。在项目的 `strict` 配置下，`null` 不能赋给 `boolean`，所以这里的类型是 `boolean | undefined`，没有 `null`。当 `if (patch.completed !== undefined)` 成立时，TypeScript 会把 `patch.completed` 收窄为 `boolean`；`false !== undefined` 为 `true`，所以“取消完成”的更新同样会进入分支。这正是不能写 `if (patch.completed)` 的原因。`todoRepository.ts:115-117` 就是利用这个收窄，把 `patch.completed` 推进 `values`。

上面的 `count: number | null` 示例要同时判断 `null`，是因为它的类型里确实有 `null`；这里的类型不同。外部传进来的 `null` 则在入口被挡掉——`src/features/todos/validation.ts:105-111` 是：

```ts
if ("completed" in input) {
  if (typeof input.completed !== "boolean") {
    return { ok: false, error: "completed 字段必须是 true 或 false。" };
  }

  patch.completed = input.completed;
  hasSupportedField = true;
}
```

`typeof null` 是 `"object"`，不是 `"boolean"`，所以请求里带 `completed: null` 会在这里返回 `400`；`completed: false` 则会通过。`src/app/api/todos/[id]/route.ts:45-52` 又保证只有 `validation.ok` 为 `true` 才调用 `updateTodo(id, validation.patch)`。所以到仓库函数时，`patch.completed` 只可能是 `boolean | undefined`，只需排除 `undefined`。

还要注意：`values` 的类型是 `unknown[]`，TypeScript 本身并不阻止向它 `push(null)`；运行时的保证来自入口的 `validateTodoPatch`，而不是这里的 `!== undefined`。如果某个函数可能直接收到原始 JSON，就应在边界调用校验函数，而不是在每个下游函数里零散补 `!== null`。

**追问：写成 `if (patch.completed == true || patch.completed == false)` 行不行？**

以当前类型和入口校验为前提，它结果碰巧正确（未提供时两个比较都是 `false`），但不推荐：

- 它依赖 `==` 的隐式转换——`"" == false`、`0 == false`、`"1" == true` 都为 `true`，这里只是碰巧已经被校验过。
- 它把“字段是否提供”写成了“值是否等于 true 或 false”，意图变模糊。
- 想显式检查运行时类型，应写 `typeof patch.completed === "boolean"`（见 2.5 节），不要用 `==`。

`??` 和 `||` 的差别，也是同一条“转成布尔”规则在起作用：`||` 是“左边为真就返回左边，否则返回右边”，`??` 是“左边不是 `null` / `undefined` 就返回左边，否则返回右边”。

```js
const rawCount = 0;

rawCount ?? 10; // 0：不是 null/undefined，原样保留
rawCount || 10; // 10：0 是假值，所以取了右边
```

换成别的值，结果分别是：

| `x` 的值 | `x \|\| 10` | `x ?? 10` |
| --- | --- | --- |
| `0` | `10` | `0` |
| `""` | `10` | `""` |
| `false` | `10` | `false` |
| `NaN` | `10` | `NaN` |
| `null` | `10` | `10` |
| `undefined` | `10` | `10` |

想保留合法的 `0`、`false`、`""` 就用 `??`；就是要连空字符串也一起回退，才用 `||`。如果判断的本来就是布尔值，`if (flag)` 没问题；如果值可能是数字或字符串，就把条件写明白，例如 `if (count !== 0)`、`if (title.length > 0)`。

> 项目里常见写法：`const row = result.rows[0]; return row ? mapTodoRow(row) : null;`，用三元表达式把 `undefined` 转成显式的 `null`。TypeScript 的 `strictNullChecks` 会要求你在使用可选值前先排除空值。

### 1.4 对象、数组、解构和展开

项目里的数据几乎都是“普通对象（plain object）+ 数组”：`Todo` 是对象，待办列表是 `Todo[]`，`RequestInit` 是 `fetch` 的配置对象。它们和 Kotlin `data class` 的差别是：没有构造器、没有 `copy`、没有 `equals` 生成，只是 JSON 风格的结构。

- **解构（destructuring）**——从数组或对象中按位置/字段名直接把值取成局部变量，相当于 Kotlin 的多声明，但对象解构是按字段名而不是 `componentN()`。
- **展开语法（spread syntax，`...`）**——把数组元素或对象可枚举属性“摊开”放进新数组/新对象；做不可变更新时经常用它替代 Kotlin 的 `copy(...)`。
- **剩余参数 / 剩余元素（rest）**——收集位置剩下的参数或元素到新数组。

```js
const todo = { id: 1, title: "买牛奶", completed: false };
const todos = [
  { id: 1, title: "买牛奶", completed: false },
  { id: 2, title: "交电费", completed: true },
];

todo.title;     // "买牛奶"：按字段名读
todos[0].title; // "买牛奶"：按位置读，下标从 0 开始
todos.length;   // 2
todos[9];       // undefined：越界不抛错
```

**解构：对象按字段名取，数组按位置取**

```js
const todo = { id: 1, title: "买牛奶", completed: false };

const { title, completed } = todo; // 变量名 = 字段名
title;     // "买牛奶"
completed; // false

const { id: todoId } = todo; // 重命名：把 id 字段取出来，存进 todoId
todoId; // 1

const { priority = "普通" } = todo; // 默认值：字段不存在时用 "普通"
priority; // "普通"

const [first, second] = ["买牛奶", "交电费"]; // 数组按位置取
first;  // "买牛奶"
second; // "交电费"

const [, secondTitle] = ["买牛奶", "交电费"]; // 第一个位置留空，用逗号跳过
secondTitle; // "交电费"

let a = 1;
let b = 2;
[a, b] = [b, a]; // 解构赋值：交换两个变量
a; // 2
b; // 1
```

- 解构是拿左边的“模式”去右边的值里取。对象解构按字段名匹配（也可以重命名），数组解构只看位置；`const [x] = [10, 20]` 只拿到 `10`。
- 解构默认值只在对应值是 `undefined`（或字段不存在）时生效；值是 `null`、`0`、`""` 时会原样拿到，不会套用默认值。例如 `const { completed = true } = { completed: false }` 得到的仍是 `false`。
- React 的 `useState` 返回 `[当前值, setter]` 这样的数组，所以项目里的 `const [todos, setTodos] = useState<Todo[]>(initialTodos);` 就是普通的数组解构。

**嵌套解构**

```js
const payload = {
  user: { name: "小明", roles: ["admin", "dev"] },
  tags: ["工作", "生活"],
};

const {
  user: { name, roles: [firstRole] },
  tags: [firstTag],
} = payload;

name;      // "小明"
firstRole; // "admin"
firstTag;  // "工作"
```

冒号后面如果还是 `{ }` 或 `[ ]`，表示继续往下一层拆：`user: { name }` 是“取出 `user`，再从里面取 `name`”，并没有创建名为 `user` 的变量。这里每个数组只取了第一项，所以 `"dev"`、`"生活"` 没有变量接住。

**剩余元素 / 剩余属性（rest）**

```js
const [head, ...rest] = [10, 20, 30];
head; // 10
rest; // [20, 30]：剩下的元素收集成一个新数组

const { id, ...fields } = { id: 1, title: "买牛奶", completed: false };
id;     // 1
fields; // { title: "买牛奶", completed: false }：除 id 外的字段

const { id: todoId, ...otherFields } = { id: 1, title: "买牛奶", completed: false };
todoId;      // 1
otherFields; // { title: "买牛奶", completed: false }
```

`...` 写在解构左边（`{ }` 或 `[ ]` 里）时是 **rest**，收集“剩下的”；写在右边或函数调用里时才是 **spread**，展开成多个值。`rest` 必须放在最后；对象 rest 得到新对象（浅拷贝），数组 rest 得到新数组。

**函数参数解构**

```js
function formatTodo({ title, completed }) {
  return `${completed ? "已完成" : "未完成"}：${title}`;
}

formatTodo({ title: "买牛奶", completed: false }); // "未完成：买牛奶"
```

调用时还是传一个对象，只是形参位置直接把这个对象的字段拆成变量。项目里的 `TodoItem({ todo, isPending, onToggle, onRename, onDelete }: TodoItemProps)`、`TodoComposer({ onCreate }: TodoComposerProps)` 和 `ErrorPage({ error, retry }: ErrorPageProps)` 都是这种写法。注意：实参不能是 `undefined`（例如调用 `formatTodo()`），否则解构会抛 `TypeError`；可以写成 `function formatTodo({ title, completed } = {})`，给整个参数一个默认对象。

**展开语法：复制、合并、覆盖**

```js
const active = [{ id: 1, title: "买牛奶", completed: false }];
const completed = [{ id: 2, title: "交电费", completed: true }];

const all = [...active, ...completed]; // 合并成新数组，共两项
const copy = [...all];                 // 新数组
copy === all;                          // false：外层不是同一个数组
copy[0] === all[0];                    // true：里面仍然是同一个对象（浅拷贝）

Math.max(...[3, 7, 2]); // 7：把数组摊开成三个实参，等价于 Math.max(3, 7, 2)
```

```js
const todo = { id: 1, title: "买牛奶", completed: false };

const changed = { ...todo, completed: true };
const reversed = { completed: true, ...todo };

changed;            // { id: 1, title: "买牛奶", completed: true }
todo;               // { id: 1, title: "买牛奶", completed: false }：原对象没变
reversed.completed; // false：写在后面的 ...todo 覆盖了前面的 true

const withTitle = { ...todo, title: "改标题" }; // 覆盖已有字段，其余字段照搬
const withPriority = { ...todo, priority: "高" }; // 新增字段
```

- 对象展开从左往右写入属性：`{ ...todo, completed: true }` 是“先铺开 `todo`，再用 `completed: true` 覆盖同名字段”；顺序反过来，`...todo` 里的 `completed: false` 就会盖掉前面的 `true`。
- 对象展开和数组展开都是**浅拷贝（shallow copy）**：只复制最外层容器。`copy[0]`、`{ ...todo }` 里的嵌套对象仍是同一个引用；如果 `todo` 里还有对象字段 `detail`，改 `const shallow = { ...todo }; shallow.detail.title = "新标题"` 会连带改到 `todo.detail.title`。项目里的 state 对象只有一层需要改的字段，所以浅拷贝就够。
- 函数调用里可以展开实参（`Math.max(...numbers)`）；JSX 里也可以展开属性，`<svg {...props}>` 会把 `props` 的每个键值对变成 JSX 属性（见 `icons.tsx`）。

**项目里的真实写法**

- `const { id: rawId } = await ctx.params;`（`src/app/api/todos/[id]/route.ts:27`）——对象解构 + 重命名：路由参数对象里的 `id` 取出来命名为 `rawId`。
- `export function TodoItem({ todo, isPending, onToggle, onRename, onDelete }: TodoItemProps)`（`TodoItem.tsx:27`）——函数参数解构。
- `const [todos, setTodos] = useState<Todo[]>(initialTodos);`（`TodoApp.tsx:75`）——对 `useState` 返回的数组做解构。
- `setTodos((current) => [created, ...current]);`（`TodoApp.tsx:109`）——数组展开，把新待办放在最前面并产生新数组。
- `return [...todos];`（`selectors.ts:20`）——筛选“全部”时也返回副本，而不是原数组。
- `function Icon({ children, ...props }: IconProps)` 和 `<svg ... {...props}>`（`icons.tsx:15`、`icons.tsx:27`）——对象 rest 把其余属性收进 `props`，再用 JSX 展开传给 `<svg>`。

**剩余参数（rest parameters）**

```js
function sum(...numbers) {
  return numbers.reduce((total, n) => total + n, 0);
}

sum(1, 2, 3); // 6：numbers 是 [1, 2, 3]
sum();        // 0：numbers 是 []
```

函数声明里的 `...numbers` 把任意多个实参收集成一个真数组，必须放在参数列表最后。它和 `arguments` 对象不同：`arguments` 不是真数组，箭头函数里也没有 `arguments`。

### 1.5 数组处理：`filter`、`map`、`reduce`

- **`filter`（过滤）**——保留回调返回 `true` 的元素，返回新数组。
- **`map`（映射）**——把每个元素变换成另一个值，返回等长的新数组。
- **`reduce`（归约）**——带初值遍历并累积成单个结果，类似 Kotlin 的 `fold`。

三个方法都是数组实例方法，都接收一个回调，由数组按顺序对每个元素调用一次，**用回调的返回值决定下一步**：`filter` 用它决定这一项留下还是丢掉，`map` 用它作为新数组的对应项，`reduce` 用它作为下一轮的累计值。同一个数组做三件事：

```js
const todos = [
  { id: 1, title: "买牛奶", completed: false },
  { id: 2, title: "交电费", completed: true },
  { id: 3, title: "取快递", completed: false },
];

const active = todos.filter((todo) => !todo.completed);
active; // [{ id: 1, ... }, { id: 3, ... }]，只剩未完成的两项

const titles = todos.map((todo) => todo.title);
titles; // ["买牛奶", "交电费", "取快递"]，长度仍是 3

const completedCount = todos.reduce(
  (total, todo) => total + (todo.completed ? 1 : 0),
  0,
);
completedCount; // 1
```

- `filter` 的回调返回布尔值，返回 `false` 的项被丢掉；原数组不变。
- `map` 的回调返回值就是新数组的对应项：上面的 `todos.map((todo) => todo.title)` 把对象数组变成字符串数组。原数组同样不变。
- `reduce` 的回调接收 `(累计值, 当前元素)`，第二个参数 `0` 是累计值的初始值；`todo.completed ? 1 : 0` 把 true/false 变成 1/0，最后得到已完成数量 `1`。不传初始值时累计值会从数组第一项开始，类型也更难推断，所以这里显式传了 `0`。

它们都是即时求值的：和 Kotlin 的 `List.map` 一样会立即生成新数组，不是 `Sequence` 的惰性流。`selectors.ts` 里的真实写法：

```ts
export function filterTodos(todos: readonly Todo[], filter: TodoFilter): Todo[] {
  if (filter === "active") {
    return todos.filter((todo) => !todo.completed);
  }

  if (filter === "completed") {
    return todos.filter((todo) => todo.completed);
  }

  // 返回副本而不是原数组，避免调用者不小心直接改到 React 的 state。
  return [...todos];
}

export function countTodos(todos: readonly Todo[]): TodoCounts {
  const completed = todos.reduce(
    (total, todo) => total + (todo.completed ? 1 : 0),
    0,
  );

  return {
    all: todos.length,
    active: todos.length - completed,
    completed,
  };
}
```

`"all"` 分支不是直接 `return todos`，而是 `return [...todos]`：内容一样，但返回新数组，调用者以后改动返回值也不会影响 React 的 state；`"active"` / `"completed"` 的 `filter` 本来就会产生新数组。“未完成”数量直接用 `todos.length - completed`，不需要再遍历一次。

项目里其他 `map` 用法：`result.rows.map(mapTodoRow)`（`todoRepository.ts:56`）传入的是已定义好的函数 `mapTodoRow`，等价于 `.map((row) => mapTodoRow(row))`；`visibleTodos.map((todo) => <TodoItem ... />)`（`TodoApp.tsx:201`）把每条待办映射成 JSX；`FILTERS.map((option) => ...)`（`TodoApp.tsx:163`）把筛选配置映射成按钮。`TodoApp` 每次渲染都会直接重算 `counts`、`visibleTodos`，没有为它们额外维护 state（见 3.3 节）。

### 1.6 模块：ES Module 的 `import` / `export`

- **ES Module（ESM，ECMAScript 模块）**——现代 JS 标准的模块系统：一个文件导出声明的值，另一个文件按相对路径或包名导入；类似 Kotlin 的 `package` + `import`，但模块边界由文件显式声明。
- **`export` / `import`**——具名导出用 `export function foo`，导入时写 `import { foo } from "./x"`；`export default` 导出默认值，导入时可自定义名字。
- **类型导入（type-only import，`import type`）**——只把类型拿来检查，编译后这条语句会消失，适合避免运行时依赖。

下面是一个最小的导出/导入示例（独立示例，不是项目源码）：

```ts
// math.ts
export const PI = 3.14; // 具名导出（named export）
export function add(a: number, b: number): number {
  return a + b;
}
export default function multiply(a: number, b: number): number {
  return a * b;
}

// main.ts
import multiply, { PI, add } from "./math";
import times from "./math"; // 默认导出可以随便起名，multiply 和 times 是同一个函数

multiply(2, 3); // 6
times(2, 3);    // 6
add(2, 3);      // 5
```

- `import { PI, add } from "./math"` 只拿具名导出，名字必须和导出一致（可以用 `import { add as plus }` 改名）；`import multiply from "./math"` 拿的是默认导出，名字随意。一个文件可以有多个具名导出，但最多一个 `export default`。
- 项目里的真实用法：`src/features/todos/selectors.ts` 具名导出 `filterTodos`、`countTodos`，`TodoApp.tsx` 用 `import { countTodos, filterTodos } from "./selectors";` 导入；`src/app/page.tsx` 用 `export default async function HomePage() {...}` 默认导出页面，`layout.tsx`、`error.tsx` 也是默认导出。
- 类型要单独导入：`import type { Todo, TodoFilter } from "./types";`（`TodoApp.tsx:9`）。`import type` 只导入类型，编译后消失；也可以写成 `import { useRef, useState, type FormEvent } from "react";`（`TodoComposer.tsx:3`），在普通 import 里用 `type` 标出类型导入。

`export` 只是模块的对外出口：只有写了 `export` 的顶层声明才能被其他文件 `import`；没写 `export` 的声明只在当前文件内可用。它不会把变量挂到全局，也不会自动执行模块，必须有别的文件 `import` 才会加载。`export type TodoPatch` 导出的是类型，编译后不存在（`validation.ts:1` 用 `import type { TodoPatch } from "./types"` 导入）；`export function validateTodoPatch` 导出的是运行时真正存在的函数（`route.ts:3` 用普通 `import { parseTodoId, validateTodoPatch } from "@/features/todos/validation"` 导入）。`export async function PATCH` 只是导出一个 async 函数，语法一样；`route.ts` 里的 `GET` / `PATCH` 和 `export const dynamic` 则是 Next.js 按这些具名导出识别路由入口和配置（见 4.4 节）。

本项目的约定：`src/features/todos` 里的功能文件用相对路径互相导入；`src/app` 和 `src/lib` 之间常用 `@/...` 路径别名（在 `tsconfig.json` 中映射到 `./src/*`）。`scripts/db.mjs` 用 `.mjs` 后缀强制 Node.js 按 ESM 解析；`package.json` 没有 `"type": "module"`，因此普通 `.js` 在 Node 里默认走 CommonJS。应用代码里的 `.ts/.tsx` 则交给 Next.js（Turbopack + SWC）构建，不直接由 Node 执行。

### 1.7 Promise、`async` / `await` 与事件循环

**先看 A → B → C → D 是怎么来的**

```js
console.log("A");
setTimeout(() => console.log("D"), 0);
Promise.resolve().then(() => console.log("C"));
console.log("B");
// 实际输出：A → B → C → D
```

`D` 的回调写在 `C` 前面，`setTimeout` 的延迟还是 0，为什么反而是 C 先输出？因为这段代码只有 A、B 是**现在**执行的；另外两行只是“登记回调，以后再做”。JS 把这些回调分成两类，执行的先后不同：

| 类型 | 本例中的回调 | 什么时候执行 |
| --- | --- | --- |
| 微任务 microtask | `Promise.resolve().then(...)` 里的 C | 当前这段同步代码跑完，立即清空整个微任务队列 |
| 宏任务 macrotask | `setTimeout(...)` 里的 D | 微任务清空以后，事件循环再取下一个宏任务 |

事件循环（event loop）可以粗略地记成一句话：

> 取一个宏任务，执行它的同步代码 → 清空这期间产生的所有微任务 → 再取下一个宏任务。

常见的微任务是 Promise 的 `.then` / `.catch` / `.finally` 回调和 `await` 之后的恢复；常见的宏任务是 `setTimeout` / `setInterval` 的回调、用户点击等事件回调和网络 I/O 回调。

逐行看本例：

| 步骤 | 这一步做了什么 | 控制台输出 |
| --- | --- | --- |
| 1 | `console.log("A")` 立即执行 | `A` |
| 2 | `setTimeout(..., 0)` 向定时器登记回调 D，然后继续往下走；还没执行 D | `A` |
| 3 | `Promise.resolve()` 得到一个已经成功的 Promise；`.then(...)` 把回调 C 放进微任务队列，也不会现在执行 | `A` |
| 4 | `console.log("B")` 立即执行；到这里，当前这轮同步代码结束 | `A`、`B` |
| 5 | 事件循环清空微任务队列：执行 C | `A`、`B`、`C` |
| 6 | 再取下一个宏任务：定时器到点，执行 D | `A`、`B`、`C`、`D` |

所以 `setTimeout(..., 0)` 的 0 不是“插到当前代码的下一行”，而是“最早 0 毫秒后排进宏任务队列”。Promise 的回调先输出，也不是因为 Promise 比定时器“快”，而是**微任务总会在下一个宏任务之前被清空**。等待期间浏览器还可以渲染页面、处理点击；这些回调始终在同一条主线程上跑，不会多开线程。Android 的 `Handler.postDelayed(runnable, 0)` 很像这里 `setTimeout`：都只是把任务排到主线程队列后面。

**`await` 只暂停当前函数，不暂停整个页面**

```js
async function run() {
  console.log("1");
  await Promise.resolve();
  console.log("3");
}

console.log("0");
run();
console.log("2");
// 输出：0 → 1 → 2 → 3
```

调用 `run()` 不会等它整个跑完才返回。`async` 函数从开头执行到第一个 `await` 是同步的：所以先打印 1；遇到 `await` 时，`run` 暂停，把“之后再做”的打印 3 留到微任务里，然后把控制权交回调用者，接着打印 2。当前同步代码结束后，微任务恢复 `run`，才打印 3。

即使 `await` 的是一个已经成功的 Promise，后面的代码也要先让出当前这一轮，因此这里的顺序是 `0 → 1 → 2 → 3`。`await` 不会阻塞线程：它只是暂停当前这个 async 函数，主线程仍然可以去执行别的代码、响应点击和渲染。

**Promise：先拿一张“结果稍后送到”的取件单**

Promise（承诺对象）表示一次将来才有结果的异步操作。它有三种状态：

- **pending（待定）**：还没有结果；
- **fulfilled（已兑现）**：成功了，带一个结果值；
- **rejected（已拒绝）**：失败了，带一个失败原因（通常是 `Error`）。

状态只会从 pending 变成 fulfilled 或 rejected 一次，之后不能再改变。你可以先在它上面登记两件事：成功了怎么处理（`.then(...)`）、失败了怎么处理（`.catch(...)`）；`.finally(...)` 无论成败都会执行。`.then()` 还会返回一个新的 Promise，所以可以链式调用。大多数时候我们直接从 `fetch` 或 `async` 函数拿到 Promise，很少自己 `new Promise(...)`。

```js
function loadTodoCount() {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      const ok = true; // 本例模拟一次异步加载
      if (ok) {
        resolve(3); // 成功：结果 3 交给未来 await 或 .then
      } else {
        reject(new Error("加载失败")); // 失败：交给 catch
      }
    }, 1000);
  });
}

loadTodoCount()
  .then((count) => console.log(`共 ${count} 条待办`))
  .catch((error) => console.error("失败：", error));

console.log("不等待异步结果，先执行这里");
// 先输出“不等待异步结果，先执行这里”，约 1 秒后输出“共 3 条待办”
```

- 调用 `loadTodoCount()` 会立刻返回 Promise，不会等 1 秒；所以后面那行“不等待…”先打印。
- `new Promise(...)` 里的函数会立即同步执行，它做的事是安排异步工作，并决定将来在什么时刻调用 `resolve` 或 `reject`。
- `.then(...)` / `.catch(...)` 只是**登记**回调；它们不会在登记的那一行当场执行。等 Promise 完成，回调才会作为微任务被调度——这回到了上面 A → B → C → D 的规则。

Promise 可以类比 Kotlin 的 `Deferred` / `Future`：都是“结果容器”。但普通 Promise 没有 `Job` 那样的父子取消关系；要取消 `fetch`，得给它传入 `AbortController` 的 `signal`。

**`async` / `await`：把 Promise 写成从上到下的顺序代码**

多个步骤都要等结果时，一层层 `.then(...)` 会把代码嵌得很难读。`async` / `await` 是同一套 Promise 机制的另一种写法（独立示例）：

```ts
async function loadTodoCount(): Promise<number> {
  const response = await fetch("/api/todos");
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = await response.json();
  return data.todos.length;
}

async function logTodoCount(): Promise<void> {
  try {
    const count = await loadTodoCount();
    console.log(`共 ${count} 条待办`);
  } catch (error) {
    console.error("读取待办数量失败：", error);
  }
}
```

- **`async`**：函数前面加了 `async`，调用它会返回一个 Promise。函数里 `return 1` 相当于成功兑现一个结果为 1 的 Promise；`throw` 相当于返回一个已拒绝的 Promise。`loadTodoCount()` 的返回类型就是 `Promise<number>`。
- **`await`**：写在 async 函数里，等右边的 Promise 完成并取出结果；同时让当前函数暂停，主线程继续做别的事。它之后剩下的代码会作为微任务在适当的时候恢复执行。
- 如果 `await` 的 Promise 失败了，`await` 这一行就相当于 `throw` 一个错误，最近的 `try/catch` 可以抓住它。上面的 `logTodoCount` 用 `catch` 接住 `loadTodoCount` 里任意一个 `await` 或 `throw` 产生的失败；`loadTodoCount` 自己没有 `catch`，错误就沿着 Promise 链向上走。
- **`fetch` 只在网络层出错（或请求被 abort）时才会 reject**；服务器返回的 404 / 500 仍然算拿到了响应，`response.ok` 会是 `false`，所以代码里要自己检查 `if (!response.ok)` 并 `throw`。详见第 5 章。

项目里的真实调用链也是这样一层层 `await`：`TodoComposer.tsx` 的 `handleSubmit` 里 `await onCreate(validation.title)` → `TodoApp.tsx` 的 `handleCreate` 里 `await createTodoRequest(title)` → `todoApi.ts` 的 `request()` 里 `await fetch(url, init)`。每一层都等下一层返回，失败从最里面向上传回组件，最后由 `TodoComposer` 的 `try/catch` 显示错误；等待时页面不会被冻结。

最后，`Promise.all` 可以同时等多个 Promise（例如 `const [a, b] = await Promise.all([loadA(), loadB()])`：两个操作马上一起开始，全部成功才继续；任意一个失败就立即失败）。本项目每次操作只发一个请求，暂时用不到并发编排。

### 1.8 回到源码看 JS 惯用法

| 位置 | 你会看到的写法 | 白话注释 |
| --- | --- | --- |
| `todoRepository.ts` | `result.rows.map(mapTodoRow)` | 把每一行通过函数映射成 `Todo`；函数名 `mapTodoRow` 是值，不是调用结果。 |
| `todoRepository.ts` | `const row = result.rows[0]` | 数组下标访问，不存在的元素是 `undefined`，需先 `if (!row)` 检查。 |
| `todoRepository.ts` | `result.rowCount ?? 0` | `pg` 的 `rowCount` 可能为 `null`，这里回退为 0。 |
| `TodoComposer.tsx` | `inputRef.current?.focus()` | 等 DOM 节点挂载后才 `focus()`；`current` 可能为空。 |
| `TodoApp.tsx` | `[created, ...current]`、`current.filter(...)` | 用展开或数组方法产生新数组，不直接修改 state。 |

### 1.9 为什么 JavaScript 会这样：历史局限性

看到 `==` 的隐式转换、`typeof null === "object"`、`var` 的全局污染和层层回调，很容易问：为什么会有这样一门“危险”的语言？不是设计者故意选危险，而是它最初只是一门用几天赶出来、为网页添加小交互的脚本语言，后来成了浏览器里唯一通用的语言，被迫长大。

- **1995 年，约 10 天的原型。** Netscape 的 Brendan Eich 在约 10 天内做出原型，最初叫 Mocha、LiveScript，后来为配合 Java applet 的宣传改名为 JavaScript；它和 Java 没有关系，设计上受 Scheme（函数是一等公民）和 Self（原型继承）影响。Netscape 想在浏览器里面向网页作者提供 Java applet 之外的“胶水语言”。
- **当时的使用场景极小。** 目标用户是网页作者，不是大型系统的工程师；一个脚本只做表单校验、按钮反馈这类几十到几百行的代码。没有模块、没有构建、没有 npm，所以语言故意省掉类型声明和编译步骤。
- **“宽松”在当时是卖点。** 动态类型、`==` 的自动转换、自动分号插入、`this` 的灵活绑定、函数声明提升，都是为了降低门槛、让非专业开发者也能写两行代码。用今天“大型工程 + 不可信输入”的标准看，其中一些成了坑。
- **只提供当时够用的最小能力。** ES2015 之前没有 `let` / `const`（只有函数作用域的 `var`）、没有 `class`、没有 `import` / `export`，脚本靠全局变量和 `<script>` 标签共享；异步只有单线程事件循环和回调，Promise 到 ES2015 才标准化，`async` / `await` 到 ES2017。数字只有 IEEE 754 的 `number`，所以有 `NaN !== NaN` 等问题；`typeof null === "object"` 也是最早实现里的类型标记 bug。
- **安全边界按“页面”做。** 浏览器用同源策略隔离不同网站，但同一个来源下的所有脚本共享页面权限。任何 XSS 注入的 JS 都能读写 DOM、发请求、读取可读的 cookie；早期没人预期一个页面会加载几十个第三方包。

**为什么后来不能直接改掉？**

JavaScript 在 1997 年就进入 ECMAScript 标准（ECMA-262）。网页不会重新编译再发布，改变旧行为会让大量已有网站直接坏掉，所以标准长期遵循“不做破坏性修改”：

- 不能把 `==` 改成 `===`，也不能给 `typeof null` 换结果；只能提供 `===`、严格模式、新 API 这类更安全的选择来绕开。
- ES5（2009）的 `"use strict"` 是可选开启的：要在文件或函数顶部显式写才生效。它禁止隐式全局变量、禁止 `with` 等，但没有改变 `==` 的转换规则。
- ES2015（ES6）补上了 `let` / `const`、`class`、模块、Promise 等；之后还增加了可选链 `?.`、空值合并 `??` 等。它们的共同点是**只新增、不推翻**，旧代码仍按旧规则运行。

**为什么风险后来变大了？**

2009 年 Node.js 把 JS 引擎搬到服务端，JS 开始直接访问文件、网络和数据库；npm 让一个项目依赖成百上千个包，这些包拥有完整进程权限。语言面向的用户从“小网页作者”变成了“全栈工程师”和“随机的第三方包”。TypeScript（2012）补上了编译期类型，但类型会被擦除，运行时仍要校验外部输入（见 2.5 节）；CSP、`iframe sandbox`、ESLint 的 `eqeqeq` 等，是后来加上去的工程防线。

一句话：**历史局限性来自 10 天原型的生存压力、小脚本的适用场景、浏览器“不能破坏旧网页”的兼容性约束，以及 1990 年代没有成熟包管理和大型工程的经验。** JavaScript 是带着这些妥协成为全民语言的；今天只能在兼容它的前提下，用严格模式、类型系统、运行时校验和工具链一层层补。

<a id="chapter-2"></a>
## 第 2 章　TypeScript：静态类型层，以及它在运行时为何消失

对 Kotlin 开发者来说，TypeScript 阅读门槛通常不在基本类型，而在三件事：**结构化类型**、**联合类型 / 类型收窄**，以及“**类型和值不是一回事**”。记住 `type` 不会生成类、枚举或运行时校验。

### 2.1 类型擦除与运行时校验

- **类型注解（type annotation）**——`title: string`、`Promise<void>` 这类写法，只供编译器检查。
- **类型擦除（type erasure）**——TypeScript 编译成 JavaScript 后所有类型注记都被移除，运行时拿不到类型信息；这与 JVM 泛型擦除有相似之处，但 TypeScript 连类字段的声明类型也一并消失。
- **静态检查（static checking）**——`npm run typecheck` 运行 `next typegen && tsc --noEmit`，只检查、不产出文件；真正把 TS/TSX 变成浏览器可执行 JS 的是 Next.js 的构建工具链（默认打包器 Turbopack，底层由 SWC 完成转译）。

因此项目有两条互补的防线：`Todo`、`TodoPatch` 让编译器帮你抓字段名拼错；`validation.ts` 的 `validateTodoTitle` / `validateTodoPatch` 在运行时检查 JSON，因为请求体完全由外部控制。即便 HTTP 输入在类型上声明成 `Todo`，也没有任何自动保障。

“擦除”是什么意思？下面这个 TS 函数会被编译器检查参数必须是字符串，但编译出的 JS 里类型注记已经全部消失：

```ts
function greet(name: string): string {
  return `你好，${name}`;
}
```

```js
function greet(name) {
  return `你好，${name}`;
}
```

所以源码里写 `greet(123)` 会报类型错误，可一旦编译成 JS 再执行，函数不会做任何运行时检查，只会照常输出“你好，123”。

### 2.2 用 `type` 描述形状；结构化类型

```ts
export type Todo = {
  id: number;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TodoPatch = {
  title?: string;
  completed?: boolean;
};
```

- **可选属性（optional property）**——属性名后的 `?` 表示该字段可以缺失，或为 `undefined`。所以 `TodoPatch` 允许 `{ title: "..." }`，也允许 `{}`；后者由 `validateTodoPatch` 在运行时拒绝。
- **只读数组（readonly array）**——`readonly Todo[]` 只限制通过这个类型去改元素（不能 `push`、不能写 `todos[0]`），不是深度冻结，也不是 Kotlin 的 `List` 运行时不可变。
- **结构化类型（structural typing）**——TS 不要求类型 `implements` 某个接口，只要对象的形状兼容就可以赋值。Kotlin 的 `interface` 是名义类型：必须显式声明实现。
- **`interface` vs `type`**——两者都能描述对象形状；项目统一用 `type`。差异主要在声明合并和扩展写法，本项目的业务类型不涉及这些边界。

**`title?: string` 不是“初始化”**

`?` 是可选属性标记，不是默认值，也不会生成运行时代码。在 `tsconfig.json:7` 的 `strict: true` 下，读取 `patch.title` 的类型是 `string | undefined`：字段可以整个不写；写了必须是 `string`；`null` 不在这个类型里。这个写法在“只传要改的字段”的更新对象里非常常见，`TodoPatch` 就是：改标题时只传 `title`，勾选完成时只传 `completed`。

```ts
const a: TodoPatch = {}; // 合法：两个字段都可选
const b: TodoPatch = { completed: false }; // 合法：false 是 boolean
const c: TodoPatch = { title: "买牛奶", completed: true };
const d: TodoPatch = { completed: null }; // 编译错误：null 不在 boolean | undefined 中

function normalizeTitle(patch: TodoPatch): string {
  patch.title.trim(); // 编译错误：patch.title 可能是 undefined
  if (patch.title !== undefined) {
    return patch.title.trim(); // 这个分支里已收窄为 string
  }
  return "";
}
```

项目没有开启 `exactOptionalPropertyTypes`，所以显式写 `{ title: undefined }` 也能通过类型检查；如果开启了这个选项，就只允许“整个省略”，不允许显式赋 `undefined`。

这只是 TypeScript 的编译期保证。`?` 和类型注解编译后都会消失：接口收到的 JSON 仍可能是 `{ "completed": null }`。所以 `validateTodoPatch` 要在运行时检查 `"completed" in input` 和 `typeof input.completed !== "boolean"`；只有通过校验、`validation.ok` 为 true 之后的 `TodoPatch` 才有这层保证（见 1.3 节和 2.5 节）。

**结构化类型看的是“有没有这些字段”**

```ts
type HasCompleted = { completed: boolean };

function countCompleted(items: readonly HasCompleted[]): number {
  return items.filter((item) => item.completed).length;
}

const todo = {
  id: 1,
  title: "买牛奶",
  completed: false,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

countCompleted([todo]); // 合法：Todo 包含 completed: boolean，不需要 implements HasCompleted
countCompleted([{ title: "买牛奶" }]); // 编译错误：缺少 completed
```

`todo` 的字段比 `HasCompleted` 多，仍然可以传：TS 只要求“目标类型需要的字段都在”。反过来，少了 `completed` 就报错。`HasCompleted` 和 `countCompleted` 是为说明规则临时起的独立示例，项目里没有。

### 2.3 联合类型、字面量联合、可辨识联合

- **联合类型（union type）**——`A | B` 表示“要么是 A，要么是 B”，类似 Kotlin 中一个父类型下有多个子类型，但无需继承关系。
- **字面量类型（literal type）**——`"all"`、`"active"`、`"completed"` 各自是一个类型，不只是字符串值。
- **字面量联合（literal union）**——多个字面量组成的联合。项目用 `type TodoFilter = "all" | "active" | "completed"` 约束筛选值，写错字符串会在编译期报错。它**只是类型**，不会生成运行时枚举对象；需要在运行时遍历时，另行定义数组（例如 `FILTERS`）或使用 `as const`。

**`as const`（常量断言）**——让字面量保持最窄的类型、数组变成只读元组，防止被推断成普通 `string[]`。例如 `const FILTERS = [...] as const` 可以让 `FILTERS[0].value` 仍是字面量而非 `string`。

```ts
const FILTERS = [
  { value: "all", label: "全部" },
  { value: "active", label: "未完成" },
  { value: "completed", label: "已完成" },
] as const;

type TodoFilter = (typeof FILTERS)[number]["value"];
// 等价于 type TodoFilter = "all" | "active" | "completed"

FILTERS[0].value; // 类型是 "all"，不是宽泛的 string
FILTERS.push({ value: "active", label: "重复" }); // 编译错误：as const 后数组是只读元组
```

如果去掉 `as const`，`FILTERS[0].value` 会被推断成 `string`，`(typeof FILTERS)[number]["value"]` 也就退化成了 `string`，起不到约束筛选值的作用。注意项目里的 `TodoApp.tsx:39-43` 并没有用 `as const`，而是显式声明 `const FILTERS: readonly FilterOption[] = [...]`，其中 `FilterOption.value` 已经是 `TodoFilter`，同样把值限制住了。

- **可辨识联合（discriminated union）**——共用同一个标签字段（discriminant），用该字段的不同字面量区分分支的对象联合。例如 `TitleValidationResult` 的 `ok: true` / `ok: false`：

```ts
type TitleValidationResult =
  | { ok: true; title: string }
  | { ok: false; error: string };

function handle(result: TitleValidationResult) {
  if (result.ok) {
    return result.title;
  }
  return result.error;
}
```

它和 Kotlin `sealed interface` 的角色相似：`if (!result.ok) return` 或 `if (result.ok) ... else ...` 后，TS 会按标签把联合收窄成具体分支。**类型收窄（narrowing）**就是这种“在某个控制流分支里，编译器临时知道更精确类型”的能力，相当于更通用的 smart cast。

差别在于：Kotlin `when` 对 sealed 类型有穷尽性检查；TS 的 `if/switch` 不做穷尽检查（除非你写辅助函数配合 `never`）。本项目的 `validation.ts` 用 `{ ok: true, ... } | { ok: false, ... }` 把校验结果做成可辨识联合，调用处先检查 `validation.ok`。

### 2.4 泛型、`Record` 与工具类型

- **泛型（generics）**——`<T>` 在编译期把类型当参数传递，与 Kotlin 泛型用法相近，同样会被擦除；不能写 `x is T`，也不能在运行时 `new T()`。
- **`Record<K, V>`**——构造“键来自联合类型 K、值为 V”的对象类型。`Record<TodoFilter, number>` 等价于要求 `all`、`active`、`completed` 三个键都是 `number`。可以看成编译期的 `Map<Enum, Int>` 约束，但运行时仍然是普通对象。
- **`Partial<T>`**——把 T 的所有属性变成可选；本项目手写了 `TodoPatch`，没有直接用 `Partial<Todo>`，因为只允许改 `title` 和 `completed`。
- **`Pick<T, K>` / `Omit<T, K>`**——保留或去掉指定字段的工具类型；`Partial`、`Record`、`Pick`、`Omit`、`ReturnType`、`Awaited` 都只是类型运算，编译后无痕迹。

`Record` 和泛型函数（独立示例）：

```ts
type TodoCounts = Record<TodoFilter, number>;

const counts: TodoCounts = { all: 3, active: 2, completed: 1 };
counts.all;     // number
counts.missing; // 编译错误：TodoCounts 没有 missing 这个键

function firstItem<T>(items: readonly T[]): T | undefined {
  return items[0];
}

const firstNumber = firstItem([1, 2, 3]); // T 被推断为 number，类型是 number | undefined
const firstTitle = firstItem(["买牛奶", "交电费"]); // T 被推断为 string

firstItem<number>([1, 2, 3]); // 也可以显式写类型实参 <number>
```

工具类型可以组合已有类型，不用重复写字段：

```ts
type TodoDraft = Omit<Todo, "id" | "createdAt" | "updatedAt">;
// { title: string; completed: boolean }

type TodoTitleOnly = Pick<Todo, "title">;
// { title: string }

type TodoUpdate = Partial<Pick<Todo, "title" | "completed">>;
// { title?: string; completed?: boolean }
```

- `TodoUpdate` 和项目手写的 `TodoPatch` 形状相同；项目里没有 `TodoUpdate` 这个别名，这里只是演示 `Partial`、`Pick` 的组合。`Partial<Todo>` 会把五个字段（包括 `id`）都变成可选，表达不了“只允许改 `title` 和 `completed`”这条约束。
- **`Promise<T>`**——Promise 完成后结果的类型。项目里的 `listTodos(): Promise<Todo[]>` 表示“调用后马上拿到一个 Promise，等它成功完成才会得到 Todo 数组”：调用处写 `const todos = await listTodos();`，此时 `todos` 的类型是 `Todo[]`。`async` 函数里抛出的错误会让返回的 Promise 变成 rejected。

### 2.5 `unknown`、`never`、类型守卫和类型断言

一个高频疑问是：“TypeScript 不是有类型吗，为什么还要校验？”答案是：**类型声明管编译期，`unknown` + 运行时检查管外部输入**。

- **`unknown`（未知类型）**——表示“现在不知道是什么”，不能直接读属性或调用；必须先 `typeof`、`instanceof`、`Array.isArray`、类型守卫等收窄。外部输入（JSON、`catch` 的 error）经常用 `unknown`。
- **`any`（任意类型）**——直接关闭类型检查的逃生门；除了极少数互操作场景不推荐使用。`unknown` 和外来的 `any` 不同：前者强迫你先验证。
- **`never`（不可能类型）**——永不出现的值，常用于穷尽检查；业务数据里几乎不会直接用到。
- **类型守卫（type guard）**——一个返回 `value is 某种类型` 的函数；返回 `true` 的分支里编译器会按这个类型处理。项目里的 `isRecord` 定义为 `(value: unknown): value is Record<string, unknown>`，并在运行时真的检查 `typeof === "object"`、非 `null`、非数组。
- **类型断言（type assertion，`as T`）**——只告诉编译器“请按 T 处理”，运行时不做转换也不验证，等价于类型层面的强制转换。Kotlin 的 `as` 在运行时检查并可能抛 `ClassCastException`；TS 的 `as` 不会。所以 `const data = (await response.json()) as TodoResponse` 只是标注，不代表响应真的长这样。
- **非空断言（non-null assertion，后缀 `!`）**——告诉编译器“我保证它不是 null/undefined”，同样没有运行时检查。项目避免靠 `!` 过编译，通常用 `if (!row)`、`?.` 等显式处理。

```ts
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateTitle(input: unknown): { ok: true; title: string } | { ok: false; error: string } {
  if (typeof input !== "string") {
    return { ok: false, error: "待办内容必须是一段文字。" };
  }
  // 此分支内 input 已被收窄为 string，可以调用 trim()。
  return { ok: true, title: input.trim() };
}
```

上面这个 `validateTitle` 只演示类型收窄，省略了空字符串和长度检查；真实的 `validateTodoTitle` 会继续检查这些规则。

再对比 `unknown` 和 `any`：

```ts
function readTitle(value: unknown) {
  value.trim(); // 编译错误：unknown 不能直接访问属性
  if (typeof value === "string") {
    return value.trim(); // 这个分支里已收窄为 string
  }
  return "";
}

function readTitleAny(value: any) {
  return value.trim(); // 不报错，但运行时 value 不是字符串就会崩
}
```

`unknown` 迫使你先做类型收窄；`any` 则把这条防线关掉，连拼错字段名都不会提示。项目的外部输入统一用 `unknown`。

**`typeof`：运行时判断“是什么类型”的运算符**

`typeof` 是 JavaScript 的一元运算符（不是函数，括号可加可不加），返回一个表示类型的字符串：

| 表达式 | 结果 |
| --- | --- |
| `typeof true`、`typeof false` | `"boolean"` |
| `typeof "true"` | `"string"` |
| `typeof 0` | `"number"` |
| `typeof undefined` | `"undefined"` |
| `typeof null` | `"object"`（历史遗留，不能用来判断 `null`） |
| `typeof []`、`typeof {}` | `"object"` |
| `typeof (() => {})` | `"function"` |
| `typeof 1n` | `"bigint"` |
| `typeof Symbol()` | `"symbol"` |

`validateTodoPatch` 检查 `completed` 用的就是它：

```ts
if (typeof input.completed !== "boolean") {
  return { ok: false, error: "completed 字段必须是 true 或 false。" };
}
```

这句话的拆解是：先算 `typeof input.completed`，得到 `"boolean"` / `"string"` / `"object"` 等类型名字符串；再用 `!==` 判断“这个类型名是不是不等于 `"boolean"`”。括号不是必须的，`typeof input.completed !== "boolean"` 会按这个顺序理解。

- **`typeof` 不能省。** 如果写成 `input.completed !== "boolean"`，就变成拿“值”去和字符串 `"boolean"` 比较：合法的 `true` / `false` 都不等于这个字符串，反而会被拒绝；而值恰好是字符串 `"boolean"` 时却会通过。
- 想要正向写法时，把条件反过来：`if (typeof input.completed === "boolean") { ... }`；`else` 里返回校验错误。若用直接比较，等价写法是 `if (input.completed !== true && input.completed !== false)`（这里是“且”，用 `||` 会恒为 `true`），比 `typeof` 啰嗦。
- `typeof` 同时让 TypeScript 收窄类型：`input.completed` 原本是 `unknown`，在 `typeof ... === "boolean"` 的分支里、或 `typeof ... !== "boolean"` 提前 `return` 之后，它就变成 `boolean`，可以赋给 `patch.completed`。

注意 `typeof null === "object"`，而数组也返回 `"object"`；要区分数组可用 `Array.isArray(value)`。所以它适合判断 `string` / `number` / `boolean` / `undefined` / `function`，不适合单独判断“是不是普通对象”。

`never` 用来让“所有分支都处理完了”变成编译期可检查的事实：

```ts
function assertNever(value: never): never {
  throw new Error(`未处理的筛选值：${String(value)}`);
}

function filterLabel(filter: TodoFilter): string {
  switch (filter) {
    case "all":
      return "全部";
    case "active":
      return "未完成";
    case "completed":
      return "已完成";
    default:
      return assertNever(filter); // 如果以后给 TodoFilter 加了新值却漏了 case，这里会编译报错
  }
}
```

会报错不是 `assertNever` 有魔法，而是走到 `default` 时，前面三个 `case` 已排除了 `TodoFilter` 的全部可能值，`filter` 被收窄成 `never`；把不是 `never` 的值传给它就会报错。`filterLabel` 是独立示例，项目里没有；项目在 `validation.ts` 用的是 `if (validation.ok)` 分支收窄。

### 2.6 函数类型、函数签名和 `async`

在 JS/TS 里函数是一等公民：函数可以放进变量、作为参数传入、作为返回值返回。React 的 `props` 和事件回调大量使用这种类型：

```ts
type TodoComposerProps = {
  onCreate: (title: string) => Promise<void>;
};
```

- 左侧名字 `onCreate` 是属性名，右侧 `(title: string) => Promise<void>` 是函数类型。把这个函数传给子组件，等价于在 Android 里传一个 `suspend (String) -> Unit` 回调；但 JS 的函数调用不强制在主线程或协程上下文中。
- **回调（callback）**——把函数作为参数交给另一个函数，由对方在合适时机调用。`todos.map((todo) => ...)`、`button onClick={() => setFilter(...)}` 都是回调。
- **`catch (error)` 的值类型是 `unknown`**——`strict` 模式下不能直接访问 `error.message`，要先用 `error instanceof Error` 收窄。`getTodoErrorMessage` 就同时处理 `TodoApiError`、普通 `Error` 和未知值。

把上面的类型落成一个可调用的例子（独立示例）：

```ts
async function createAndReload(onCreate: (title: string) => Promise<void>) {
  await onCreate("买牛奶"); // 由调用方把“怎么创建”传进来
}

async function saveTitle(title: string): Promise<void> {
  await fetch("/api/todos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
}

createAndReload(saveTitle); // 函数名后面不带括号：把函数本身当参数传
createAndReload((title) => saveTitle(title)); // 等价写法：传一个箭头函数
```

项目里：`TodoComposer` 接收 `onCreate: (title: string) => Promise<void>`，并通过 `await onCreate(validation.title)` 调用它（`TodoComposer.tsx:51`）；`TodoApp` 把 `handleCreate` 传给 `TodoComposer`（`TodoApp.tsx:159`），`handleCreate` 内部又 `await createTodoRequest(title)`（`TodoApp.tsx:107`）。

### 2.7 `tsconfig.json` 里真正需要关心的地方

| 配置 | 作用（白话注释） |
| --- | --- |
| `"strict": true` | 打开严格空值检查等一组严格选项；`null`/`undefined` 不会悄悄混入别的类型。 |
| `"noEmit": true` | `tsc` 只检查类型不输出 JS；实际构建由 Next.js 负责。 |
| `"target": "ES2017"`、`"lib": ["dom", "dom.iterable", "esnext"]` | 编译目标与可用的内置类型声明；`dom` 提供 `fetch`、`HTMLInputElement` 等浏览器 API 类型。 |
| `"module": "esnext"`、`"moduleResolution": "bundler"` | 使用 ESM 语法，并由 Next.js 的打包器解析导入（允许省略后缀、使用路径别名）。 |
| `"jsx": "react-jsx"` | 把 JSX 转成 React 17+ 的自动运行时调用，不需要在每个文件手动 `import React`。 |
| `"paths": { "@/*": ["./src/*"] }` | 让 `@/features/todos/types` 指向 `src/features/todos/types`，`next typegen` 配合它生成 `RouteContext` 等类型。 |
| `"isolatedModules": true` | 要求每个文件可被单独转译；类型导入（`import type`）需要写清楚。 |

<a id="chapter-3"></a>
## 第 3 章　React：函数组件、状态与重渲染

React 只负责 UI 层：把数据变成界面，并在数据变化时更新界面。它不像 Android 那样有 Activity、Fragment、View 树和 XML 布局；在这里，组件是返回视图描述的函数，路由和服务器能力由上一层 Next.js 提供。

### 3.1 组件、JSX 与 React 元素

- **React**——声明式 UI 库；可以把它放在 Compose 的生态位来理解：输入（props、state）决定输出，开发者不手动命令 View “变成什么样”。
- **函数组件（function component）**——接收一个 props 对象、返回 JSX 的函数。函数名首字母大写，JSX 才能把它当作组件；小写标签按原生 HTML 元素处理。
- **JSX（JavaScript XML）**——写在 JS 里的标签语法，例如 `<span className="filter-count">{total}</span>`。它是语法糖，构建时会被编译成普通的函数调用，不是字符串模板，也不是浏览器原生 HTML。
- **React 元素（React element）**——JSX 求值后的轻量对象，描述“这里应该有一个什么组件/节点、props 是什么”。它是不可变的描述，不是 DOM 节点，也不保存 state。

```tsx
function TodoCount({ total }: { total: number }) {
  return <span className="filter-count">{total}</span>;
}
```

这里的 `{ total }` 是**参数解构（parameter destructuring）**：直接从 props 对象里取出 `total`，等价于 Kotlin 写 `fun TodoCount(props: Props)` 后再用 `props.total`。

这个 `TodoCount` 是为说明语法写的独立示例，项目里没有这个组件。使用它时把 `total` 作为 JSX 属性传进去：

```tsx
<TodoCount total={3} />
```

构建时这段 JSX 会被转成 `jsx(TodoCount, { total: 3 })` 这样的函数调用（由 `react/jsx-runtime` 提供，`tsconfig.json` 的 `"jsx": "react-jsx"` 负责这项转换）；`{ total }` 解构出来的就是这里传入的对象。

**TSX 与 JSX 的关系：** JSX 是语法，`.tsx` 是文件后缀（TypeScript + JSX）。同一个 `.tsx` 文件里既可以写 TypeScript 类型，也可以写 JSX：

```tsx
type Props = {
  name: string;
};

export function Hello({ name }: Props) {
  return <p>你好，{name}</p>;
}
```

- `type Props`、`name: string` 是 TypeScript 的类型；`<p>...</p>` 是 JSX。
- 浏览器不会直接执行 `.tsx`。构建时类型被擦除，JSX 被改写成 `jsx(...)` 调用，最终得到普通 JavaScript。
- 项目里的 `TodoApp.tsx` 同时用了 TypeScript 和 JSX；`validation.ts` 不写 JSX，所以用 `.ts` 就够。
- TypeScript 用单独的 `.tsx` 后缀来支持 JSX，是因为 `<...>` 在 `.ts` 里还可能表示泛型；文件后缀告诉编译器按 JSX 解析。

| 文件后缀 | 内容 | 能写 JSX 吗 |
| --- | --- | --- |
| `.js` | JavaScript | 不可以（按约定） |
| `.jsx` | JavaScript + JSX | 可以 |
| `.ts` | TypeScript | 不可以 |
| `.tsx` | TypeScript + JSX | 可以 |

**一张图看：JS、TS、Node.js、React、JSX、Next.js 的关系**

它们不在同一层：JavaScript 是语言；TypeScript 是给 JavaScript 加静态类型的超集；JSX 是 JavaScript 的一种语法扩展；Node.js 是运行 JavaScript 的环境；React 是 UI 库；Next.js 是建立在 React 之上的全栈框架，服务端在本项目中运行在 Node.js 上。

```text
① 语法：谁扩展谁

JavaScript（基础语言）
  ├─ 加静态类型 ─────→ TypeScript（.ts）── 构建时类型被擦除，仍变回 JS
  ├─ 加 JSX 标签语法 ─→ JSX（.jsx）──── 构建时变成 jsx(...) 函数调用
  └─ 两种都加 ───────→ TSX（.tsx）──── 构建后也是普通 JavaScript

② 执行：谁运行谁

普通 JavaScript
  ├─→ 在浏览器里：React + React DOM → 页面 DOM
  └─→ 在 Node.js 里：Next.js 服务端 → Route Handler → PostgreSQL

③ 框架：谁把两边组织起来

Next.js = React 之上的全栈框架
  ├─ 页面用 React 写（文件路由、服务器组件、客户端组件）
  └─ 服务端运行在 Node.js 上，Route Handler 直接连接 PostgreSQL

React = 基于 JavaScript 的 UI 库（组件、state、重渲染）
JSX   = React 常用的 UI 语法，最终只是 JS 函数调用
```

**一句话记：** JavaScript 是语言，TypeScript 和 JSX 是它的语法扩展，Node.js 是运行环境，React 是 UI 库，Next.js 是建立在 React 之上、服务端运行在 Node.js 上的全栈框架。它们不在同一层，不是依次替代的关系。

- TypeScript 代码要先构建成 JavaScript 才能执行；浏览器和 Node.js 执行的都是 JavaScript，不是 TypeScript 类型。
- JSX 不是 HTML，也不是模板引擎；它要构建成 `jsx(...)` 调用，再由 React 生成页面。React 可以用 JSX 写组件，但 JSX 不等于 React。
- Node.js 不是语言，也不等于 React；它只是 JavaScript 的运行时。React 可以运行在浏览器里，Next.js 则利用 Node.js 运行服务器端。
- Next.js 既不是语言也不是运行时，而是框架：它在 React 之上提供文件路由、服务器组件和 Route Handler，把浏览器端的 React 页面和 Node.js 服务端连成一条链路。
- 项目里 `TodoApp.tsx` 同时用到了 TypeScript 类型、JSX 标签和 React；`route.ts` 则运行在 Node.js 的 Next.js 服务端。

**最容易混的几组概念（先记结论，细节见对应小节）**

| 容易混的 | 关键区别 | 详见 |
| --- | --- | --- |
| `===`、`!==` / `==`、`!=` | `===`、`!==` 不做类型转换；`==`、`!=` 先按规则隐式转换。平时用 `===` / `!==`；只有 `x == null` 这个惯用法同时判断 `null` 和 `undefined`。 | §1.2 |
| `??` / `\|\|` | `??` 只在左边是 `null` / `undefined` 时取右边；`\|\|` 把 `0`、`false`、`""` 这些假值也当作缺失。 | §1.3 |
| `undefined` / `null` | `undefined` 常表示没传、没赋值、可选属性没给；`null` 是显式写出的空值。`typeof null === "object"` 是历史遗留的 bug。 | §1.3 |
| `if (completed)` / `completed !== undefined` | `completed: false` 是有效值，`if (completed)` 会把它误当成“没提供”；检查可选布尔值用 `completed !== undefined`。如果类型是 `boolean \| null \| undefined`，`null` 也要单独查。 | §1.3 |
| `typeof x !== "boolean"` / `x !== "boolean"` | `typeof` 返回类型名字符串（`"boolean"`、`"string"`、`"undefined"`、`"object"` 等）。漏掉 `typeof` 就是拿值和字符串比较，合法的 `true` / `false` 也会被拒绝。 | §2.5 |
| `any` / `unknown` | `any` 放弃类型检查；`unknown` 用之前必须先验证、收窄。来自 JSON 等外部的输入先用 `unknown`。 | §2.5 |
| `type` / `interface` | 都是 TypeScript 的编译期形状描述，多数情况可以互换，编译后都会消失。 | §2.2 |
| TypeScript 类型 / 运行时校验 | 类型注解在编译后被擦除；HTTP JSON 不会因为注解就符合类型。入口仍要用 `unknown` + 运行时检查。 | §2.1、§5.3 |
| JSX / HTML | `<div>` 在 TSX 里是 JSX，编译成 `jsx("div", ...)` 的 React 元素，再由 React DOM 生成真实 DOM。`className`、`onClick`、`{}` 是 JSX 的写法。 | §3.1 |
| Server Component / Client Component | App Router 默认是服务器组件；文件顶部写 `"use client"` 才进浏览器，才能用 Hook 和事件。 | §4.2 |
| `async` / `await` 与 Promise | `async` 函数一定返回 Promise；`await` 只暂停当前 async 函数，不阻塞线程。事件循环先清空微任务（Promise 回调、`await` 恢复），再执行定时器等宏任务。 | §1.7 |

### 3.2 `useState`：状态存在组件实例里

```tsx
const [todos, setTodos] = useState<Todo[]>(initialTodos);
const [filter, setFilter] = useState<TodoFilter>("all");
const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(() => new Set());
```

- **Hook**——React 挂在函数组件上的小型能力 API（`useState`、`useEffect`、`useRef` 等）。它们只能在组件函数的顶层调用，不能放到 `if`、循环或嵌套函数里；React 靠调用顺序把每个 Hook 对应到组件实例的存储槽。
- **`useState`**——返回一个二元组 `[当前值, setter]`；数组解构只是给它起名字。首次挂载用传入的初始值，之后重渲染拿到的是之前存下来的值，所以每次重渲染执行 `useState(initialTodos)` 不会把状态重置。
- **惰性初始化（lazy initializer）**——给 `useState` 传函数 `() => new Set()`，只在首次渲染时执行一次；如果直接写 `useState(new Set())`，每次渲染都会白建一个 Set（虽然只采用第一个）。`pendingIds` 用 `ReadonlySet<number>` 标注，编译期不允许对引用调用 `add/delete`，运行时实际仍是 Set。
- **setter 不是同步改当前变量**。调用 `setTodos(...)` 是通知 React 安排一次重渲染；在本次函数调用里 `todos` 仍是旧值。下一次渲染才拿到新值。以旧值为输入时用**函数式更新（functional update）**：`setTodos((current) => [created, ...current])`，避免闭包里的旧值造成丢失更新。

### 3.3 重渲染、派生值和纯函数

当 state 或 props 变化时，React 重新执行组件函数并生成新的 React 元素树，再与上一次结果对比，只把差异提交给 DOM。整个过程叫 **重渲染（re-render / render）**；树对比的过程叫 **协调（reconciliation）**。

和 Compose 的相似点：界面由状态推导，状态变更触发重新计算。不同点：

- Compose 编译器会围绕可跳过性、细粒度重组做优化；React 默认就是重新执行整个组件函数，靠协调器决定 DOM 的最小变更，可以再加 `memo` 等优化，但本项目没有使用。
- `useState` 不像 ViewModel：组件卸载、页面刷新、进程重建后就没有了；它不是跨配置变更的持久状态。刷新后列表之所以还在，是因为 `page.tsx` 从 PostgreSQL 重新读出来，不是 React state 被恢复了。
- 渲染函数应当保持纯：不要在渲染期间改 state、发请求、写全局变量。副作用放到事件处理器或 `useEffect`。

**派生值（derived value）**——能由已有 state 直接算出来的值，不必再建一份 state。项目在 `TodoApp` 每次渲染时直接执行：

```tsx
const counts = countTodos(todos);
const visibleTodos = filterTodos(todos, filter);
```

`countTodos`、`filterTodos` 都是纯函数：不改传入数组、不依赖外部可变状态。若把 `counts` 也放 state，就必须保证四个修改路径都同步更新它，反而容易不一致。React 里大量渲染期计算是正常且廉价的；只有真的测出瓶颈时再做记忆化（`useMemo`），本项目没有用。

### 3.4 props、事件和受控输入

**props（properties，属性）**——父组件传给子组件的参数，对子组件只读。子组件通过函数类型的 props 把事件冒泡回父组件：**单向数据流（one-way data flow）**——数据往下传，用户操作借由回调往上通知，由持有 state 的组件决定怎么更新。

```tsx
<TodoItem
  key={todo.id}
  todo={todo}
  isPending={pendingIds.has(todo.id)}
  onToggle={handleToggle}
  onRename={handleRename}
  onDelete={handleDelete}
/>
```

- **事件处理器（event handler）**——事件发生时 React 才去调用它的函数。`onClick={handleToggle}` 是把函数本身传过去；`onClick={handleToggle()}` 会在渲染时立刻调用，通常不是你要的效果。需要传参数时包一层箭头函数：`onClick={() => setFilter(option.value)}`。
- **合成事件（synthetic event）**——React 跨浏览器的包装事件对象。项目里写类型的是 `FormEvent<HTMLFormElement>`、`KeyboardEvent<HTMLInputElement>`，它们来自 `react` 的类型导出，不是手写 DOM 接口。
- **受控输入（controlled input）**——输入框的显示值来自 state，用户的每次按键通过 `onChange` 把新值写回 state。例如 `TodoComposer` 的 `value={title}` 与 `setTitle(event.target.value)`；和 Compose 的 `value + onValueChange` 同构，也就是 **state 是唯一数据源（single source of truth）**。
- 表单的 `onSubmit` 里必须先 `event.preventDefault()`，否则浏览器会执行原生表单提交，整页刷新并丢掉内存里的 state。React 里的 `maxLength` 只是 `<input>` 的 HTML 约束，`validateTodoTitle` 仍会在代码里执行，因为直接请求 API 可以绕过 HTML。

### 3.5 不可变更新、列表渲染和 `key`

JS 对象和数组是引用类型；直接执行 `todos.push(created)` 或 `todo.completed = true` 会修改原对象，且引用没变。React 的状态比较通常用 `Object.is`，可能据此跳过重渲染；并发渲染下还会导致新旧 UI 共享同一份被改坏的数据。因此 React 里的惯例是：**每次更新都产生新容器和新元素**。

```tsx
setTodos((current) => [created, ...current]);
setTodos((current) => current.map((todo) => (todo.id === id ? updated : todo)));
setTodos((current) => current.filter((todo) => todo.id !== id));
```

这三行分别对应新增、替换更新、删除。`map` / `filter` / 展开会返回新数组，但只是浅复制：未改变的对象条目仍共享引用。这和 Kotlin 对不可变集合的期望相近，但 JS 没有编译期强制，只靠约定与代码审查。

**列表渲染（list rendering）**——用 `visibleTodos.map((todo) => <TodoItem ... />)` 把数组映射成元素数组。每个元素必须给 `key`，本项目用数据库 id。**`key`** 是 React 在协调时识别“双渲染之间哪个条目还是同一个条目”的身份，不是 Android 的 View ID，也不是普通 prop；不要用数组下标，否则排序或删除后可能复用错组件状态。

列表的真实写法（节选 `TodoApp.tsx:201`）：

```tsx
{visibleTodos.map((todo) => (
  <TodoItem
    key={todo.id}
    todo={todo}
    isPending={pendingIds.has(todo.id)}
    onToggle={handleToggle}
    onRename={handleRename}
    onDelete={handleDelete}
  />
))}
```

`map` 对每个 `todo` 返回一个 `<TodoItem ... />` React 元素，整个结果是元素数组；`key` 写在 `map` 返回的最外层元素上，React 用它判断“这一项的 id 没变，还是同一条待办”。

### 3.6 Hooks：副作用与 DOM 引用

- **副作用（side effect）**——与外部世界交互、无法只靠参数计算的事情（订阅、日志、发请求、改 DOM）。`useEffect` 在渲染结果提交到 DOM 后运行；依赖数组变化时重新执行；返回的清理函数在下一次执行前或卸载时调用，类似 `DisposableEffect` 的 `onDispose`。
- 本项目的 `useEffect` 只出现在 `src/app/error.tsx`：把错误 `console.error` 到浏览器控制台，依赖是 `[error]`。需要用户主动触发的事情（点击、提交）放在事件处理器里，不要误放进 `useEffect`。
- **`useRef`（引用）**——保存一个跨重渲染稳定存在的 `.current` 值，修改它不会触发重渲染；常用于拿 DOM 节点或存定时器。React 类型写法 `useRef<HTMLInputElement>(null)` 表示 `current` 的类型是 `HTMLInputElement | null`；`inputRef.current?.focus()` 等价于在提交完成后把焦点交给输入框，作用类似 Android 的 `requestFocus()` / Compose 的 `FocusRequester`。

### 3.7 本项目没有采用的 Android 层：ViewModel / Flow / DI

这个项目刻意保持小体量：

| Android 常见分层 | Todo Local 对应方式 |
| --- | --- |
| Activity/Fragment + ViewModel 持有 screen state | 状态放在 `TodoApp` 客户端组件；没有 ViewModel，也没有 StateFlow/LiveData |
| Repository 接口 + UseCase + Hilt 注入 | `TodoApp`、`TodoComposer`、`TodoItem` 组件直接导入 `todoApi.ts` 的函数；服务器端 Route Handler 直接导入 `todoRepository.ts` |
| Retrofit Service 接口 | `todoApi.ts` 手写四个请求函数；没有接口定义和代码生成 |
| DataStore / Room 存 UI 状态 | 状态只存在组件内存（刷新丢失）；只有 Todo 本身持久化到 PostgreSQL |

但“服务器/客户端边界”承担了与 Android 模块边界类似的约束：有 `useState`、事件和浏览器 API 的文件写 `"use client"`；访问 `pg` 的模块只被 Route Handler 和服务器组件导入。`TodoApp` 的职责只是协调：它把请求函数包装成 `handleCreate`/`handleToggle` 等回调并下发给子组件，子组件本身不直接发请求，这一点仍然类似“UI 不直接访问数据源”的纪律，只是没有用接口和容器强制执行。

另外，本项目采用**乐观更新的反面**：勾选、重命名、删除都先等待 API 成功，再用服务器返回的对象更新 state。等待期间通过 `pendingIds` 禁用对应条目的按钮；失败时 state 不变，只在对应组件显示错误。不存在“先改 UI 再回滚”的逻辑。

<a id="chapter-4"></a>
## 第 4 章　Next.js：文件路由、服务器组件与 Route Handler

**Next.js** 是 React 的**元框架（meta-framework）**——在 React 这个 UI 库之上规定路由、构建、服务端渲染、接口写法的一整套框架。它让“前端页面”和“Node.js 后端”共用同一个 `src/` 项目，但并没有消除两边的运行时边界。

### 4.1 App Router：目录就是 URL

**App Router（应用路由器）**——Next.js 以 `src/app` 文件夹结构定义路由的机制。核心约定：

| 文件/目录 | 作用 |
| --- | --- |
| `src/app/layout.tsx` | 所有页面共享的根布局：`<html>`、`<body>`、全局样式、metadata。`children` 是当前页面。 |
| `src/app/page.tsx` | 根路径 `/` 的页面（服务器组件）。 |
| `src/app/error.tsx` | 该路由段的错误边界：页面渲染抛错时显示它。 |
| `src/app/globals.css` | 全局 CSS。样式与本次讨论的技术栈无关。 |
| `src/app/api/todos/route.ts` | `/api/todos` 的 HTTP 接口：导出 `GET`、`POST`。 |
| `src/app/api/todos/[id]/route.ts` | `/api/todos/:id` 的 HTTP 接口：`[id]` 是**动态段（dynamic segment）**，访问 `/api/todos/7` 时 `id` 为 `"7"`；导出 `PATCH`、`DELETE`。 |

这和 Android 在 Manifest 显式注册 Activity 不同：URL 直接从文件位置推导出来；`page.tsx` 负责渲染，`route.ts` 负责 JSON 接口。

### 4.2 服务器组件与客户端组件

Next.js App Router 中，`src/app` 下的组件**默认是服务器组件**。`src/app/page.tsx` 没有 `"use client"`，而且是 `async` 函数：它直接 `await listTodos()` 查数据库，把结果作为 `initialTodos` 传给 `<TodoApp />`。

- **服务器组件（Server Component，RSC）**——只在服务器运行的 React 组件，可以直接读数据库、文件或环境变量；其函数代码不会进入浏览器 bundle。不能用 `useState`、事件处理器、`window`。RSC 不是 HTML 字符串模板，它还会生成一种紧凑的组件描述数据。
- **客户端组件（Client Component）**——文件第一行写 `"use client"` 的组件。`TodoApp.tsx`、`TodoComposer.tsx`、`TodoItem.tsx`、`error.tsx` 都是客户端组件。这个指令标出的是**边界**：该文件及其导入的模块会进入客户端 bundle，可以在浏览器中使用 Hook 和浏览器事件。
- `"use client"` 不等于“只在浏览器运行”。首屏时 Next.js 也会在服务器预渲染客户端组件生成 HTML；浏览器加载 JS 后再进行 **水合（hydration）**，给这些 HTML 接上事件和交互。
- **可序列化的 props（serializable props）**——从服务器组件传给客户端组件的 props 必须能跨边界传递（普通对象、数组、字符串、数字、布尔、null 等）；不能把函数、数据库连接对象或 `Pool` 当 props 传给客户端。本项目的 `page.tsx` 只传 `initialTodos={initialTodos}` 这样的纯数据。

### 4.3 首次打开 `/` 发生了什么

```text
1. 请求进入 Next.js 的 Node.js 进程
2. 找到 src/app/page.tsx；它是服务器组件，可以 async
3. await listTodos() → pg 连接池 → PostgreSQL SELECT
4. 服务器把 initialTodos 传给 <TodoApp />，生成首屏 HTML / RSC payload，同时准备客户端组件 JS
5. 浏览器收到 HTML 先显示内容，再下载并执行客户端 JS 完成 hydration
6. 之后点击、输入只在浏览器内触发 React 状态更新
7. 需要写入时，客户端用 fetch 调 /api/todos，不重新走 page.tsx
```

注意第 3 步：首次加载不是浏览器先发 `GET /api/todos`。页面服务器组件直接调用 `listTodos()`，`todoApi.ts` 里的 `listTodosRequest` 目前没有调用方，是给以后客户端刷新列表预留的。

**动态渲染（dynamic rendering）**——每次请求都重新生成页面/数据，而不是在构建时缓存结果。`page.tsx` 和两个 Route Handler 文件都导出了 `export const dynamic = "force-dynamic"`，语义是“本轮请求现场查询数据库，读到的是最新的待办”。`page.tsx` 的 `todayLabel` 也在服务器格式化后作为字符串传下，避免服务器与客户端时区不同导致 hydration 内容不一致。

### 4.4 Route Handler：在同一个 Next.js 项目里写 HTTP 接口

**Route Handler（路由处理器）**——`route.ts` 中导出的 `GET`、`POST`、`PATCH`、`DELETE` 函数，每个对应同名 HTTP 方法。它使用 Web 标准的 `Request` / `Response`，`NextResponse.json(body, { status })` 是 Next.js 提供的便捷构造器。Route Handler 相当于后端 Controller，但这里没有 Nest/Spring 那套注解和 DI：

```ts
import { NextResponse } from "next/server";
import { listTodos } from "@/features/todos/todoRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const todos = await listTodos();
  return NextResponse.json({ todos });
}
```

（真实 `GET` 还包了 `try/catch`，出错返回 500；`POST` 会解析 JSON、校验标题，再调用 `createTodo`。）

- **`runtime = "nodejs"`**——告诉 Next 这段处理函数运行在 Node.js 运行时，而不是 Edge Runtime；`pg` 依赖 Node 的 socket 等能力，所以必须声明。可以类比“这段代码需要 JVM 而不是受限的 ART 环境”，只是运行环境不同。
- **`params` 是 Promise**——Next.js 16 的动态路由处理器第二个参数 `ctx` 的类型是 `RouteContext<"/api/todos/[id]">`，其 `params` 需要 `await`：`const { id: rawId } = await ctx.params;`。旧版 Next.js 教程里直接读 `context.params.id` 的同步写法不适用于本项目。`RouteContext` 是 `npm run typecheck` 里 `next typegen` 生成的类型。
- **`_request` 下划线**——`DELETE` 不使用第一个参数，但处理器签名要求有 `Request`，于是命名为 `_request`，表示有意忽略。

动态路由的 PATCH 处理器会这样拿到 id（节选 `src/app/api/todos/[id]/route.ts:23-32`，省略了 import 和后面的校验）：

```ts
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/todos/[id]">,
) {
  const { id: rawId } = await ctx.params;
  const id = parseTodoId(rawId);

  if (id === null) {
    return NextResponse.json({ error: "待办编号不正确。" }, { status: 400 });
  }
  // ...之后读取请求体、校验并调用 updateTodo
}
```

第一行解构加 `await`：先等 `ctx.params` 这个 Promise 完成，再从得到的对象里把 `id` 取出来重命名为 `rawId`，然后才交给 `parseTodoId` 校验。如果以为 `ctx.params` 是同步对象而直接写 `ctx.params.id`，拿到的是 `undefined`。

### 4.5 错误边界和服务器 / 客户端的数据流

`src/app/error.tsx` 是路由级的 **错误边界（error boundary）**：当 `page.tsx` 的 `await listTodos()` 抛错（数据库没启动、密码不对等）时，Next.js 用这个界面代替默认白屏/堆栈页。它必须是客户端组件，因为 React 的错误边界要在客户端重新渲染。Next.js 16 传给它的是 `{ error: unknown; retry: () => void }`：`retry` 重新渲染出错的页面（会重新查数据库），部分旧教程里的 `reset` 在项目里并不存在。组件用 `useEffect` 记录错误，用户点「再试一次」时调用 `retry()`。注意：生产模式（`next build && next start`）下，服务器组件抛出的错误不会把原始 `error.message` 透传到浏览器，而是替换为通用提示并附带 `digest` 供对照服务端日志排查。

把两种数据流分开看就不容易混：

```text
打开页面：请求 → 服务器组件 page.tsx → 直接查库 → 初始 props → 首屏 HTML → hydration
页面操作：浏览器事件 → 客户端组件 → fetch /api/todos... → Route Handler → Repository → PostgreSQL
                                           ← JSON 响应 ← 更新 setState ← 重渲染
```

<a id="chapter-5"></a>
## 第 5 章　HTTP、JSON、SQL：请求如何穿过边界

前面几章讲的是语言和框架。这一章进入你熟悉的后端领域：网络请求、JSON 和 PostgreSQL。你用过 Retrofit、OkHttp、Room，所以这里不重复这些概念本身，重点看这个项目**没有自动生成层**之后，数据是怎样一步一步跨过浏览器、Node.js 和数据库三道边界的。

### 5.1 先看线上格式：一次 POST 到底发了什么

**接口端点（endpoint）**——一个 HTTP 方法和一个路径的组合，例如 `POST /api/todos` 负责新建，`GET /api/todos` 负责读取。它们的函数实现都在 `src/app/api/todos/route.ts` 中。

在 `TodoComposer` 的提交处理函数里，`createTodoRequest(title)` 最终发起的是这样一个 HTTP 请求：

```http
POST /api/todos HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{"title":"买牛奶"}
```

逐块看：

- **请求方法（HTTP method）**——`GET` 读取、`POST` 新建、`PATCH` 只改指定字段、`DELETE` 删除；这是客户端和服务器约定好的动词。
- **请求头（request header）**——随请求一起发送的元数据。`Content-Type: application/json` 告诉服务器“正文是一段 JSON”。它不是业务数据，也不放在正文里。
- **请求体（request body）**——真正承载数据的部分。`JSON.stringify({ title })` 把一个 JS 对象**序列化（serialization）**成 JSON 文本，通过 `fetch` 发出去。
- **状态码（HTTP status code）**——服务器处理结果的数字分类。创建成功用 `201 Created`；成功但无正文用 `204 No Content`；输入有误用 `400 Bad Request`；找不到资源用 `404 Not Found`；服务端异常用 `500 Internal Server Error`。

创建成功时，服务器返回：

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"todo":{"id":8,"title":"买牛奶","completed":false,"createdAt":"2026-12-17T02:00:00.000Z","updatedAt":"2026-12-17T02:00:00.000Z"}}
```

- **JSON（JavaScript Object Notation）**——一种纯文本的数据格式，由对象、数组、字符串、数字、布尔和 `null` 组成。键必须用双引号，不能写注释或尾逗号；它不是 JS 对象，也不是 TypeScript 类型。
- **反序列化（deserialization）**——客户端用 `await response.json()` 把返回的 JSON 文本解析回 JS 对象。这个结果是 `any`；`todoApi.ts` 用 `as TodoResponse` 标注它，但 `as` 只是让编译器闭嘴，不会检查字段是否真的存在（第 2 章的规则在边界上同样成立）。
- JSON 里没有 `Date` 类型。`todoRepository.ts` 的 `mapTodoRow` 把 PostgreSQL 返回的 `Date` 对象用 `.toISOString()` 转成字符串，因此前端 `Todo` 类型里的 `createdAt` / `updatedAt` 是 `string`。要参与日期运算，得先 `new Date(createdAt)`。
- 数据库列名是 `created_at` 这种 **snake_case**，TS 业务对象用 `createdAt` 这种 **camelCase**；`mapTodoRow` 手写字段转换就是数据库模型和 API 模型的边界。

**幂等（idempotent）**——同一个请求执行一次和执行多次，最终效果相同。`GET`、`DELETE` 和设成固定值的 `PATCH` 都符合；`POST` 每次都会插入新行，所以通常不幂等。本项目不会自动重试失败的写请求；如果以后给 `POST` 加自动重试，要同时防重复创建（例如幂等键）。

### 5.2 `fetch`、`response.ok` 和各种失败

**Fetch API** 是浏览器内置的 HTTP 客户端，`fetch(url, init)` 返回 `Promise<Response>`。它和 Retrofit 最大的差别是没有自动错误处理、没有转换器、没有接口代理：

- `fetch` 只会在**网络层**失败（连接被拒、断网等）时 reject；服务器返回 400、404、500 时，Promise 依然会成功兑现为一个 `Response`。必须检查 `response.ok`（状态码 200–299 时为 `true`）。
- `todoApi.ts` 的私有 `request(url, init)` 把这些细节集中起来：捕获网络异常后抛出 `TodoApiError`，把状态码记为 `0`；拿到响应后如果 `!response.ok`，就读取服务器返回的 `{ error: "..." }` 再抛 `TodoApiError(message, status)`；只有成功才把 `Response` 交还给调用方。
- **`TodoApiError`** 是自定义错误类，`extends Error` 后多了 `status: number`。它在类型上是一个正常的 class，运行时可用 `instanceof` 判断。
- `readErrorMessage(response)` 尝试解析错误响应中的 JSON。如果服务器或代理返回的是 HTML 错误页，`response.json()` 会抛错，它捕获后用“请求失败（HTTP 状态码）”兜底；这就是为什么错误读取本身也要 `try/catch`。
- `getTodoErrorMessage(error: unknown)` 负责把 catch 到的未知值变成给用户看的中文：`instanceof TodoApiError` 或 `Error` 有消息就取消息，否则用固定兜底。`unknown` 是 TypeScript 的“我不知道这是什么”，使用前必须先收窄，作用类似 Kotlin 里把异常当父类再 `when (e) { is ... -> }`。

四个接口的契约可以一张表看完：

| 动作 | 方法与路径 | 请求体 | 成功响应 | 常见失败 |
| --- | --- | --- | --- | --- |
| 读取列表 | `GET /api/todos` | 无 | `200`，`{ todos: Todo[] }` | `500` |
| 新建 | `POST /api/todos` | `{ title: string }` | `201`，`{ todo: Todo }` | `400`、`500` |
| 修改 | `PATCH /api/todos/:id` | `{ title?: string, completed?: boolean }`，至少一个 | `200`，`{ todo: Todo }` | `400`、`404`、`500` |
| 删除 | `DELETE /api/todos/:id` | 无 | `204`，没有正文 | `400`、`404`、`500` |

失败响应统一是 `{ "error": "给用户看的中文提示" }`。几个容易混淆的细节：

- `DELETE` 成功是 `204 No Content`，响应体为空，所以 `deleteTodoRequest` 不调用 `response.json()`；对空正文调用 JSON 解析会失败。客户端用 `if (!response.ok)` 判断失败就够了。
- `PATCH` 的 `:id` 来自路径。URL 里的 `"8"` 是字符串，不是数字；`parseTodoId(rawId)` 先校验它是合法的正安全整数，再转成 `number`。
- 重复删除同一条待办，第二次会得到 `404`。最终状态相同（都已被删），所以它是幂等的；幂等不等于每次响应都一样。
- 页面和 API 用的是同一个 origin（协议、主机、端口相同），浏览器不需要 **跨域资源共享（CORS，Cross-Origin Resource Sharing）** 预检，本项目也没有配置 CORS 响应头。如果另建一个不同端口的网页去调这个 API，浏览器会拦；Android 原生 HTTP 客户端不受浏览器 CORS 限制，但模拟器里的 `localhost` 指模拟器自己，访问宿主机通常要另选地址（例如 `10.0.2.2`）。另外，这个 demo **没有登录和权限校验**，只适合本机运行，不能直接暴露到公网。

### 5.3 服务端的信任边界：运行时校验和状态码

**信任边界（trust boundary）**——数据从不受信任的一方进入可信系统的地方。对 Route Handler 来说，请求体、URL 参数都跨过了这条线：它们可能来自浏览器，也可能来自 `curl`、测试脚本或其他程序。

所以 TypeScript 在这里帮不上忙。`await request.json()` 在类型里返回 `Promise<any>`，而请求体运行时可能是数组、`null`、字符串，或 `{ "title": 123 }`。代码把 `any` 放进 `body: unknown`，然后显式检查：

1. **JSON 解析。** `request.json()` 遇到非法 JSON 会抛错，集合路由和单条路由都用 `try/catch` 返回 `400` 和“请求正文必须是合法的 JSON。”。
2. **`isRecord(body)`。** 这个自定义类型守卫同时排除了 `null` 和数组，因为 `typeof null === "object"`、数组的 `typeof` 也是 `"object"`。通过后 TS 才允许读取 `body.title`；运行时真正做出判断的是函数体。
3. **`validateTodoTitle(input: unknown)`。** 检查类型是字符串、`trim()` 后不为空、长度不超过 `TODO_TITLE_MAX_LENGTH = 100`；它返回 `{ ok: true, title }` 或 `{ ok: false, error }` 的可辨识联合，并且只把修剪后的干净标题交给数据库。`POST` 用 `validation.title`，不是直接用原 `body.title`。
4. **`validateTodoPatch(input: unknown)`。** 检查是不是对象、是否至少包含 `title` 或 `completed`、各自类型是否正确；只把白名单里的字段放进 `patch` 返回，其他字段忽略。这避免客户端顺手塞进 `id`、`createdAt` 之类的字段影响更新逻辑。
5. **`parseTodoId(rawId)`。** 用正则 `/^[1-9]\d*$/` 拒绝 `"foo"`、`"0"`、带空格或前导零的字符串，再用 `Number.isSafeInteger` 确认没有超出 JS 能精确表示的整数范围；返回 `number | null`。不合法就 `400`，而不是把原始字符串送进 SQL。

通过校验之后才进入数据库层。`PATCH` 时，如果 `updateTodo` 返回 `null`（没有这一行），路由返回 `404`；`DELETE` 的 `deleteTodo` 返回 `false` 也同样 `404`。数据库调用可能抛异常（数据库没启动、连接超时等），路由层用 `try/catch` 捕获，`console.error` 把完整对象打印到**运行 Next.js 的终端**，响应只给用户一句通用提示和 `500`，不把连接串或 SQL 错误泄漏给浏览器。这相当于把后端的全局异常处理分散写进了每个路由函数，本项目没有统一异常拦截器。

两句话记住这条边界：

- 前端校验的目的是及时反馈和减少无效请求，**不是安全措施**；用户可以直接绕过 UI 调 API，所以服务端必须按同样的规则再校验一次。
- 数据库的 `CHECK` 约束是最后一道保险。应用层校验和约束不一致时，违反约束的写入会变成 `500`；正常路径应当在应用层给出明确的 `400`。

### 5.4 手写 SQL：`pg`、参数化查询和连接池

项目没有用 ORM（Object-Relational Mapping，把表映射成对象的库），而是直接用 Node.js 的 PostgreSQL 驱动 **`pg`**。`todoRepository.ts` 是所有 SQL 的落点：把“待办”这个业务概念翻译成 SQL；Route Handler 只管 HTTP，两者不混。

**连接池（connection pool）**——预先维护一小批数据库连接，查询时借用、结束后归还，避免每个请求都重新做一次 TCP + 认证。`src/lib/db.ts` 创建 `pg.Pool`，`max: 5`、空闲 30 秒回收、获取连接超时 5 秒；`DATABASE_URL` 来自 `.env.local`，缺失时启动即抛出明确错误。`getPool()` 把池缓存在 `globalThis.__todoPool` 上，避免开发模式热更新时反复新建连接池。

读列表的 SQL 长这样：

```sql
SELECT id, title, completed, created_at, updated_at
FROM todos
ORDER BY created_at DESC, id DESC;
```

- `DESC` 是降序，最新创建的排最前；`id DESC` 是次级排序，创建时间相同时按 id 从大到小，保证顺序稳定。建表脚本中的索引 `(created_at DESC, id DESC)` 正好服务这个排序，不必对整表额外排序。
- `result.rows` 是 `TodoRow[]`，字段名和数据库列一致（snake_case），时间列已被 `pg` 转成 JS `Date`。`mapTodoRow` 再负责转成 API 的 `Todo`。这里的 `query<TodoRow>` 泛型只是给 `rows` 一个静态类型，不会验证数据库真的返回了这些列。

**参数化查询（parameterized query）**——SQL 文本里写 `$1`、`$2` 占位符，真实值放在第二个参数数组里，由数据库驱动按协议绑定。项目所有用户输入都走这种方式，例如：

```ts
await pool.query("DELETE FROM todos WHERE id = $1", [id]);
```

这里的 `$1` 只是占位符，不会把 `id` 的字符串拼进 SQL。绝对不能写成 `` `DELETE FROM todos WHERE id = ${id}` `` ——那正是 **SQL 注入（SQL injection）** 的入口：攻击者控制的值会被数据库当作 SQL 代码执行，而不只是普通文字。

新增和更新用 PostgreSQL 的 `RETURNING`，让一条语句同时完成写入并返回数据库生成/更新后的整行，前端不用再查一次：

```sql
INSERT INTO todos (title) VALUES ($1)
RETURNING id, title, completed, created_at, updated_at;
```

`updateTodo` 的 `SET` 子句会按 `patch` 里实际存在的字段动态拼接：`values.push(patch.title)` 保存值，``assignments.push(`title = $${values.length}`)`` 只生成 `title = $1` 这样的**占位符文本**；列名是代码里写死的分支常量，用户数据永远只在 `values` 数组中。最后无论改了哪个字段都会加上 `updated_at = NOW()`，并把 `id` 作为最后一个参数。`rows[0]` 不存在时返回 `null`，交给路由转成 `404`；没有匹配行时 `rowCount` 可能是 `null`，`deleteTodo` 用 `(result.rowCount ?? 0) > 0` 处理。

**事务（transaction）**——把多条 SQL 捆成一个“要么全成功、要么全回滚”的单元，常写作 `BEGIN … COMMIT`。本项目每次写操作只有一条 SQL 语句，`PATCH` 同时改标题、完成状态和 `updated_at` 也在同一条 `UPDATE` 里完成，所以没有显式事务。如果后续业务需要事务，多条语句必须共享同一个连接：先通过 `const client = await pool.connect()` 借出单个连接，依次执行 `BEGIN`、业务 SQL、`COMMIT`（失败则 `ROLLBACK`），并在 `finally` 中调用 `client.release()` 归还；`pool.query()` 每次可能拿到不同连接，不能直接用来拼事务。

最后是数据库约束。`db/schema.sql` 建表时除了类型和默认值，还写了：

```sql
CHECK (CHAR_LENGTH(title) BETWEEN 1 AND 100),
CHECK (CHAR_LENGTH(BTRIM(title)) > 0)
```

也就是数据库自己也不允许空串、纯空白或超过 100 个字符的标题；`id` 由数据库自增生成，`completed` 默认 `false`，`created_at` / `updated_at` 默认 `NOW()`。`TIMESTAMPTZ` 带时区保存时间点，`pg` 读出来是 `Date`；写入时不让用户自己提供这些字段。应用层校验和数据库约束是两层独立防线，不是重复劳动。

并发场景这里没有复杂处理：同一行被两个客户端同时改，最后提交的那次生效（通常说的“后写覆盖”）；本项目是本地单人 demo，没有加版本号或悲观锁。多标签页同时编辑时，A 页不会自动收到 B 页的改动，只有重新加载页面（重新执行服务器组件）才会重新读库。

<a id="chapter-6"></a>
## 第 6 章　把链路串起来：启动命令、一次新增的完整调用栈与自测

### 6.1 让它跑起来的命令

前提是本机有 Node.js `20.12` 或更高版本（项目 `package.json` 的 `engines` 要求），并且 PostgreSQL 已启动。首次拿到代码时：

```text
npm install          # 按 package.json / package-lock.json 安装依赖
npm run db:setup     # 首次：创建角色和数据库、生成 .env.local、执行建表脚本
npm run dev          # 启动 Next.js 开发服务器，默认 http://localhost:3000
```

`db:setup` 会提示输入 PostgreSQL 管理员密码，并可能根据脚本要求确认创建数据库对象；`.env.local` 里有 `DATABASE_URL`，已被 `.gitignore` 忽略，不要提交、不要贴到聊天或截图里。`npm run db:migrate` 用于以后重新执行 `db/schema.sql`（脚本是幂等的，表已存在不会重复创建）；`npm run typecheck` 是 `next typegen && tsc --noEmit`，只做静态检查；`npm run lint` 检查 ESLint 规则；`npm run build` 生成生产构建，`npm start` 启动构建产物。日常开发只需要 `npm run dev`，保存文件会热更新。若 3000 端口被占用，Next.js 会打印实际使用的端口（前端用相对路径 `/api/...` 发请求，所以会自动打到同一服务）。停止服务器按 `Ctrl+C`。

### 6.2 跟着一条“新建待办”走完全程

假设在输入框写下“周五前订票”并提交。下面每一步都能在源码里找到落点：

1. **输入阶段。** 每敲一个字符，`TodoComposer` 的受控输入触发 `onChange` → `setTitle(event.target.value)` → 组件重渲染，`<input value={title}>` 显示新值。此时只在浏览器内存里，还没有网络请求。
2. **提交前校验。** 按 Enter 或点提交按钮，触发表单 `onSubmit` → `handleSubmit(event)`，先 `event.preventDefault()` 阻止原生整页提交。`validateTodoTitle(title)` 检查空字符串、纯空格、超长；失败就把错误设在本地 `errorMessage`，直接返回。通过后进入 `isSubmitting = true` 状态，按钮和输入框相应禁用。
3. **调用父组件。** `await onCreate(validation.title)` 调用的是 `TodoApp` 传下来的 `handleCreate`。子组件不直接 `fetch`，只负责收集输入和显示结果，和前面“props 往下、事件往上”的分工一致。
4. **发 HTTP 请求。** `handleCreate` 中 `await createTodoRequest(title)` 依次经过 `request()` → `fetch("/api/todos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }) })`。`await` 让出事件循环；浏览器仍可响应界面事件。
5. **进入 Route Handler。** 请求到达 `src/app/api/todos/route.ts` 的 `POST(request)`。`request.json()` 解析正文；合法 JSON 后，`isRecord(body)` 与 `validateTodoTitle(body.title)` 再做一次运行时校验；通过的是 `trim()` 后的 `validation.title`。若 JSON 坏了或标题不合格，就在这里返回 `400`，数据库不会收到请求。
6. **查询 PostgreSQL。** `createTodo(validation.title)` 调用 `getPool().query(...)` 执行 `INSERT INTO todos (title) VALUES ($1) RETURNING ...`。数据库分配 `id`，默认填 `completed = false`、当前时间，检查约束，然后把新行返回到 `result.rows[0]`。
7. **映射成 API 模型。** `mapTodoRow(row)` 把 `created_at` / `updated_at` 的 `Date` 转成 ISO 字符串、snake_case 转 camelCase，得到 `Todo`。`POST` 最后 `NextResponse.json({ todo }, { status: 201 })` 把对象序列化成 JSON 响应。
8. **客户端检查并解析。** `request()` 看到 `response.ok === true` 才返回；`createTodoRequest` 随后 `await response.json()`，用 `as TodoResponse` 标注并把 `data.todo` 返回。记住这一步没有运行时校验，服务器响应格式要靠前后端约定和测试保证。
9. **更新 React state 并重渲染。** `handleCreate` 收到 `created` 后执行 `setTodos((current) => [created, ...current])`，并 `setFilter("all")` 让新条目可见。React 安排 `TodoApp` 重渲染：`countTodos(todos)` 和 `filterTodos(todos, filter)` 重新计算，`visibleTodos.map` 生成带 `key={todo.id}` 的新列表，新条目出现。注意界面是在服务器返回**之后**才更新，不是乐观更新。
10. **收尾。** `createTodoRequest` 完成后，`TodoComposer` 清空 `title`、`isSubmitting` 复位，并在 `finally` 中把焦点送回输入框（`inputRef.current?.focus()`）。如果第 4 步网络失败，或第 5–7 步返回 4xx/5xx，`request()` 会抛 `TodoApiError`，`handleSubmit` 的 `catch` 调 `getTodoErrorMessage` 把中文错误显示在表单下方，`title` 保留让用户重试，`todos` 完全没有变化。

把关键文件串成一条线就是：

```text
TodoComposer.tsx  --onCreate-->  TodoApp.tsx  --createTodoRequest-->  todoApi.ts
                                                                          |
                                                                 fetch POST JSON
                                                                          v
route.ts (POST)  --validate-->  validation.ts  --createTodo-->  todoRepository.ts
                                                                          |
                                                                     SQL + $1
                                                                          v
                                                                   PostgreSQL
                                                                          |
             TodoApp.setTodos (重渲染)  <--Todo--  JSON 201  <--Todo-- mapTodoRow
```

### 6.3 状态放在哪、活多久

这张表能把“为什么刷新后还在/不在”说清：

| 数据 | 当前持有者 | 生命周期 |
| --- | --- | --- |
| 待办列表的最终真相 | PostgreSQL 的 `todos` 表 | 持久化，重启进程/浏览器都还在 |
| `initialTodos` | `page.tsx` 这次请求的局部变量，作为 props 传入 | 一次请求 |
| `todos` | `TodoApp` 的 `useState` | 组件挂载期间；浏览器刷新或离开页面后按 `initialTodos` 重建 |
| `filter`、`pendingIds` | `TodoApp` 的 `useState` | 同上；纯 UI 状态不写数据库 |
| `title`、`isSubmitting`、`errorMessage` | `TodoComposer` 的 `useState` | 组件挂载期间 |
| 编辑草稿、删除确认、单条操作错误 | `TodoItem` 的局部 `useState` | 同一条待办项挂载期间 |
| `counts`、`visibleTodos` | 渲染时调 `countTodos` / `filterTodos` 计算 | 不单独存；state 变了就重算 |

和 Android 的习惯对比：这里没有 ViewModel 在屏幕旋转后保留状态，React state 也没有 SavedStateHandle；刷新就会重建。真正跨请求、跨设备一致的是数据库里的 Todo，UI 状态只是当前页面会话的临时数据。若以后要加“刷新浏览器不丢筛选条件”，可以放到 URL 查询参数或 Next.js 支持的持久化机制，但本项目没有做。

### 6.4 分层与可测试性：这个项目有意省略了什么

这不是一个微缩的 Clean Architecture 工程，不要把它当 Android 分层模板来记：

- **没有依赖注入容器。** Route Handler 直接 `import { createTodo } from "@/features/todos/todoRepository"`；`TodoApp` 直接导入 API 函数。想替换实现时要改导入/抽参数，而不是找 Hilt Module。好处是文件少、调用链短。
- **没有 Repository 接口 + UseCase 两层。** `todoRepository.ts` 就是最直接的数据访问层；`handleCreate` 这类 handler 承担了少量用例编排（调用 API、改 state、切筛选）。当业务规则复杂到需要复用或单测时，再拆 UseCase 更有依据。
- **没有全局错误中间件、日志框架和重试机制。** 每个 Route Handler 显式 `try/catch` 返回 4xx/5xx；浏览器端每个触发操作的组件 `try/catch` 设置错误文案；服务器错误用 `console.error` 打到终端。
- **按功能而不是按技术层建目录。** `src/features/todos/` 把 `types`、`validation`、`selectors`、客户端组件、`todoApi`、`todoRepository` 放在一起；对一个小功能，按领域内聚比强行分 `domain/data/presentation` 三层更容易找到代码。注意隔离的是运行时边界（server-only 的 `pg` 与浏览器代码），不是靠目录名。
- **测试现状。** 仓库里有 `typecheck`、`lint`、`build` 等脚本，但没有单元测试/端到端测试；本指南的代码块做的是离线编译/语法检查，不等同于在真实数据库中验证每条 SQL 行为。

### 6.5 把故障定位到正确的一层

| 你看到的现象 | 先看哪里 | 常见原因 |
| --- | --- | --- |
| 打开 `/` 显示错误页，终端里有查询错误 | 服务器组件 `page.tsx`、`src/lib/db.ts` | PostgreSQL 没启动、`DATABASE_URL` 不对、还没执行 `db:setup` |
| 操作后提示“连接不到本地服务器” | `todoApi.ts` 的 `request()` 网络 catch | `npm run dev` 已经停止或端口/地址不对；此时请求根本没到 Route Handler |
| 新建报“待办内容最多 100 个字。”等 | 服务端 `validation.ts` 返回的 `400` | 客户端校验被绕过、输入恰好超限或只输入空格；`validation.ts` 是规则的单一来源 |
| 修改/删除提示“这条待办不存在…” | `todoRepository.ts` 返回 `null/false` → `404` | id 不存在，或另一个标签页已经删除；不是数据库连接错误 |
| 终端有 `console.error`，浏览器提示“……失败，请确认 PostgreSQL 仍在运行” | Route Handler 的 `catch` | 数据库中途断开、SQL 违反约束、查询异常等，以终端完整错误为准 |
| 类型检查一片红 | 先跑 `npm run typecheck` 看第一个错误 | TS 是静态检查；它报了错运行时一定还没执行到这里，错误信息会指出文件与行列 |

`next dev` 的终端日志、浏览器 DevTools 的 Network 面板（看请求方法、请求体、状态码、响应体）和 React 报错页是三把不同的放大镜：**Network 面板确认线上传输，终端确认服务器端异常，类型检查捕捉源码层面的类型错误**，不要拿其中一个的“没报错”推断另外两个也正常。

### 6.6 八个自测问题

能用自己的话回答，说明这趟迁移的主要概念已经过关：

1. 为什么 `Todo` 类型不能保护 `request.json()` 读到的内容？——类型被擦除；请求体运行时可能是任何东西，必须 `isRecord` / 校验函数真检查。
2. 为什么 `fetch` 得到 404 时不会进入 `catch`？——HTTP 错误仍是成功的网络响应；要自己看 `response.ok` 并抛 `TodoApiError`。
3. 为什么 `TodoItem` 里不能直接 `push` 到 `todos`？——原地改数组不产生新引用，React 可能不重渲染；用新数组交给 setter，并保持 props 只读。
4. 为什么列表项要用 `key={todo.id}`？——重渲染时 React 靠它匹配同一项；用下标在插入/排序后可能把旧项状态配到错的行，也可能出现输入框中的值“串行”。
5. 为什么 `setTodos` 后不能马上 `console.log(todos)` 看到新值？——它是安排下一次重渲染，本次函数闭包里的 `todos` 仍是旧常量；要基于旧值更新就用函数式 setter。
6. 页面首次打开有没有调用 `GET /api/todos`？——没有。服务器组件直接 `await listTodos()` 查库；`listTodosRequest` 目前没有使用。
7. 用户绕过界面直接 `curl -X POST` 只传 `{ "completed": true }` 会怎样？——`POST` 只认 `title`，校验失败返回 `400`；直接 `PATCH` 只带 `completed` 也合法，`validateTodoPatch` 要求至少一个合法字段，不要求标题存在。
8. 为什么 SQL 不能把 `title` 直接拼进字符串？——会形成 SQL 注入；必须用 `$1` 参数化查询并传值数组，列名只能是代码里固定白名单。

### 6.7 源码地图与继续阅读

| 想看什么 | 从这里开始 |
| --- | --- |
| 页面入口、首屏查库 | [src/app/page.tsx](../src/app/page.tsx) |
| 根布局、元数据 | [src/app/layout.tsx](../src/app/layout.tsx) |
| 首屏错误页 | [src/app/error.tsx](../src/app/error.tsx) |
| 集合接口 `GET/POST /api/todos` | [src/app/api/todos/route.ts](../src/app/api/todos/route.ts) |
| 单条接口 `PATCH/DELETE /api/todos/[id]` | [src/app/api/todos/[id]/route.ts](../src/app/api/todos/%5Bid%5D/route.ts) |
| 列表状态、事件编排 | [src/features/todos/TodoApp.tsx](../src/features/todos/TodoApp.tsx) |
| 新建表单 | [src/features/todos/TodoComposer.tsx](../src/features/todos/TodoComposer.tsx) |
| 单条操作、编辑与删除确认 | [src/features/todos/TodoItem.tsx](../src/features/todos/TodoItem.tsx) |
| 浏览器端 HTTP 封装与错误类型 | [src/features/todos/todoApi.ts](../src/features/todos/todoApi.ts) |
| 输入校验、id 和 patch 校验 | [src/features/todos/validation.ts](../src/features/todos/validation.ts) |
| 筛选、计数纯函数 | [src/features/todos/selectors.ts](../src/features/todos/selectors.ts) |
| 业务类型定义 | [src/features/todos/types.ts](../src/features/todos/types.ts) |
| SQL 仓库 | [src/features/todos/todoRepository.ts](../src/features/todos/todoRepository.ts) |
| 数据库连接池、`DATABASE_URL` | [src/lib/db.ts](../src/lib/db.ts) |
| 建表 SQL 与约束 | [db/schema.sql](../db/schema.sql) |
| 初始化/迁移脚本 | [scripts/db.mjs](../scripts/db.mjs) |
| 脚本与依赖版本 | [package.json](../package.json) |
| 全部学习文档分工与进阶清单 | [学习文档总目录](./README.md) |
| Node.js 基础（模块、fs、HTTP 等） | [Node.js 学习指南](./nodejs-learning-guide.md) |
| TypeScript 与 Node 语法速查 | [TypeScript 语法快速入门](./typescript-syntax-quick-start.md) |
| 项目文件逐个说明 | [项目文件导览](./project-files-guide.md) |

<a id="glossary"></a>
## 附录　术语速查：中文 / English / 白话注释

| 中文名 | English | 白话注释 |
| --- | --- | --- |
| JavaScript | JavaScript（JS） | 浏览器和 Node.js 真正执行的语言；TypeScript 最终编译成它。 |
| TypeScript | TypeScript（TS） | 给 JavaScript 加静态类型的检查器；类型编译后消失。 |
| Node.js | Node.js | 让 JS 在浏览器外运行的运行时；本项目的 Next.js 服务端和数据库脚本都跑在它上面。 |
| npm | Node Package Manager | 安装 JS 依赖、执行 `package.json` 中脚本的包管理器。 |
| 运行时 | runtime | 真正执行代码、提供平台 API 的环境（浏览器、Node.js、JVM 都是运行时）。 |
| 事件循环 | event loop | JS 主线程的任务调度模型：同步代码 → 微任务 → 下一个宏任务，类似一个单线程 Looper。 |
| 微任务 | microtask | Promise 回调、`await` 恢复等在当前同步代码结束后优先执行的小任务队列。 |
| 宏任务 | macrotask | 定时器、I/O 等排队的任务；每轮事件循环取一个宏任务，然后清空微任务。 |
| 模块 | module | 一个文件就是一个模块；通过 `import` / `export` 共享值。 |
| ESM | ECMAScript Modules | 标准模块语法；`scripts/db.mjs` 用 `.mjs` 扩展名强制 Node.js 按 ESM 解析。 |
| 假值 / 真值 | falsy / truthy value | 放进 `if` 等条件里会被转成 `false` / `true` 的值；假值是 `false`、`0`、`-0`、`0n`、`""`、`null`、`undefined`、`NaN`。 |
| 类型注解 | type annotation | 写在变量、参数或返回值上的类型；只给编译器看。 |
| 类型擦除 | type erasure | TS 编译后类型全部消失；运行时不能根据 TS 类型分支或校验数据。 |
| 联合类型 | union type | `A \| B`，值可以是其中任意一种。 |
| 字面量联合 | literal union | `"all" \| "active" \| "completed"` 这种由字面量组成的类型；只存在编译期。 |
| 可辨识联合 | discriminated union | 用共同的标签字段区分分支的对象联合，如 `{ ok: true, ... } \| { ok: false, ... }`。 |
| 类型收窄 | narrowing | 在 `if` 等分支里让编译器知道变量是联合中的具体类型，类似 smart cast。 |
| 类型守卫 | type guard | 返回 `value is T` 的函数，用运行时代码告诉编译器一个类型事实。 |
| 类型断言 | type assertion | `value as T`：只改写编译器的认知，不执行转换或运行时检查。 |
| 非空断言 | non-null assertion | 后缀 `!`：向编译器保证不是 null/undefined，同样没有运行时检查。 |
| 结构化类型 | structural typing | 只按对象形状是否兼容判断类型，不要求 `implements`；Kotlin/Java 是名义类型。 |
| 泛型 | generics | 用类型参数写通用函数或类型，编译后同样被擦除。 |
| React | React | 声明式 UI 库；用函数组件和状态描述界面，状态改变时重新执行组件函数。 |
| 函数组件 | function component | 接收 props、返回 React 元素的函数；每次重渲染都会重新执行。 |
| JSX | JavaScript XML | 在 JS 里写类似 HTML 的标签语法，构建时编译成 `jsx()` 调用，不是模板引擎。 |
| TSX | TypeScript JSX | TypeScript + JSX 的文件后缀；`.tsx` 文件里可以同时写 TypeScript 类型和 JSX。 |
| props | properties | 父组件传给子组件的只读参数，类似构造器参数。 |
| state | 状态 | 组件自己持有的可变数据；调用 setter 会安排一次重渲染。 |
| Hook | Hook | 只能从函数组件顶层调用的小函数（如 `useState`、`useEffect`、`useRef`），用来接入状态、副作用等能力。 |
| 重渲染 | re-render / render | 重新执行组件函数并生成新的元素树，不只重画变化的那一小块。 |
| 协调 | reconciliation | React 比较新旧元素树，决定怎样最小化更新 DOM。 |
| 副作用 | side effect | 渲染之外的对外部世界的操作，比如订阅、日志、请求；`useEffect` 在渲染提交后执行它们。 |
| 状态提升 | lifting state up | 把共享状态挪到共同父组件，用 props 往下传数据和回调。 |
| 受控输入 | controlled input | 输入框显示值来自 state，每次输入走 `onChange` 更新 state，类似 Compose 的 `value + onValueChange`。 |
| React 元素 | React element | 描述 UI 的不可变普通对象；不是真实 DOM，也不含组件运行状态。 |
| Next.js | Next.js | React 之上的全栈框架：负责文件路由、服务器渲染、API Route Handler 和构建。 |
| App Router | App Router | `src/app` 目录下用文件夹和固定文件名定义路由的方式。 |
| 服务器组件 | Server Component（RSC） | 默认只在服务器执行的 React 组件，可以直接读数据库，不把组件 JS 发给浏览器。 |
| 客户端组件 | Client Component | 文件顶部有 `"use client"` 的组件，会在浏览器里运行以支持点击、状态等交互。 |
| 水合 | hydration | 浏览器加载客户端 JS，给服务器返回的 HTML 接上事件和交互的过程。 |
| 动态渲染 | dynamic rendering | 每次请求都重新生成页面/数据，不复用缓存的静态结果；本项目用 `dynamic = "force-dynamic"`。 |
| Route Handler | Route Handler | App Router 里的后端接口文件；导出 `GET`、`POST` 等函数处理同名 HTTP 方法。 |
| 错误边界 | error boundary | 捕获某个范围内渲染错误的 React/Next 机制，用友好页面替代白屏；本项目的 `error.tsx` 就是。 |
| HTTP | HyperText Transfer Protocol | 浏览器和服务器之间的请求-响应协议；由方法、URL、头、正文和状态码组成。 |
| 幂等 | idempotent | 同一请求重复执行，最终状态与执行一次相同；GET、PUT、DELETE 通常按幂等设计，POST 新建通常不是。 |
| 状态码 | HTTP status code | 服务器处理结果的数字分类：2xx 成功、3xx 重定向、4xx 客户端问题、5xx 服务端问题。 |
| 请求体 / 响应体 | request body / response body | 一次 HTTP 消息中真正承载数据的正文部分；POST/PATCH 的 JSON 放在请求体，结果放在响应体。 |
| JSON | JavaScript Object Notation | 一种只包含对象、数组、字符串、数字、布尔和 null 的文本数据格式；键必须用双引号。 |
| `fetch` | Fetch API | 浏览器内置的 HTTP 客户端，返回 `Promise<Response>`；非 2xx 不会自动 reject。 |
| 序列化 / 反序列化 | serialization / deserialization | 把内存中的对象转成文本/字节（`JSON.stringify`），或反过来解析（`JSON.parse`）。 |
| SQL | Structured Query Language | 与关系数据库交互的声明式语言，描述“要什么数据”而不是“怎么循环”。 |
| Repository | Repository 层 | 把业务操作翻译成数据库访问的层；本项目只在 `todoRepository.ts` 出现 SQL。 |
| 参数化查询 | parameterized query | 用 `$1`、`$2` 占位并单独传值，避免把输入拼进 SQL 文本造成注入。 |
| 连接池 | connection pool | 预先维护一小组可复用数据库连接，查询时借、用完还，避免每次请求都重新连接。 |
| ORM | Object-Relational Mapping | 把表映射成对象、自动生成 SQL 的库；本项目有意未使用，直接写 SQL。 |
| HTTP 方法 | HTTP method | 请求动词：GET 读、POST 新建、PATCH 局部修改、DELETE 删除。 |
| 接口端点 | endpoint | 一个 HTTP 方法与一个 URL 路径的组合，如 `POST /api/todos`。 |
| 请求头 | request header | 随请求发送的元数据，例如 `Content-Type: application/json` 说明正文格式。 |
| 同源 | same-origin | 协议、主机、端口三者都相同；同源请求不触发浏览器的跨域限制。 |
| 跨域资源共享 | CORS（Cross-Origin Resource Sharing） | 浏览器允许网页向不同源的服务器发请求的规则；本项目前端与 API 同源，没有配置 CORS。 |
| 乐观更新 | optimistic update | 不等服务器返回就先改界面，失败再回滚；本项目反其道而行，成功后才改 state。 |
| SQL 注入 | SQL injection | 把用户输入当 SQL 代码执行的安全漏洞；用 `$1` 参数化查询防止。 |
| 索引 | database index | 数据库为某列或某几列建立的查找/排序结构，让查询不必扫全表。 |
| 事务 | transaction | 把多条 SQL 组成原子单元，要么全成功、要么全回滚；本项目单条 SQL 不需要。 |
